import { execFile } from 'child_process';
import { promisify } from 'util';
import { existsSync } from 'fs';
import { rm } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolvePythonPath } from './acestep.js';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SCRIPTS_DIR = path.join(__dirname, '../../scripts');
const AUDIO_DIR = path.join(__dirname, '../../public/audio');
const PYTHON_SCRIPT = path.join(SCRIPTS_DIR, 'upsample.py');

export type UpsampleMethod = 'sinc' | 'kaiser_best' | 'kaiser_fast' | 'soxr_hq' | 'soxr_vhq';

export interface UpsampleParams {
  inputPath: string;
  targetSampleRate: number;
  method?: UpsampleMethod;
  outputFormat?: 'wav' | 'flac' | 'mp3';
  normalize?: boolean;
}

export interface UpsampleResult {
  outputUrl: string;
  outputPath: string;
  inputSampleRate: number;
  outputSampleRate: number;
  durationSeconds: number;
  fileSizeBytes: number;
  processingTimeMs: number;
}

export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

interface UpsampleJob {
  params: UpsampleParams;
  jobId: string;
  startTime: number;
  status: JobStatus;
  result?: UpsampleResult;
  error?: string;
  progress?: number;
  queuePosition?: number;
}

const activeJobs = new Map<string, UpsampleJob>();
const jobQueue: string[] = [];
let isProcessing = false;

setInterval(() => cleanupOldJobs(), 3_600_000);

function resolvePython(): string {
  // Use PYTHON_PATH env var if set, otherwise search common locations
  if (process.env.PYTHON_PATH) return process.env.PYTHON_PATH;
  const candidates = ['python3', 'python'];
  return candidates[0]; // execFile will resolve from PATH
}

async function runUpsample(job: UpsampleJob): Promise<void> {
  job.status = 'running';
  job.progress = 0;

  const { inputPath, targetSampleRate, method = 'kaiser_best', outputFormat = 'wav', normalize = true } = job.params;
  const ext = outputFormat;
  const outputFilename = `upsample_${job.jobId}.${ext}`;
  const outputPath = path.join(AUDIO_DIR, outputFilename);

  const python = resolvePython();
  const args = [
    PYTHON_SCRIPT,
    '--input', inputPath,
    '--output', outputPath,
    '--sample-rate', String(targetSampleRate),
    '--method', method,
    '--format', outputFormat,
  ];
  if (normalize) args.push('--normalize');

  const t0 = Date.now();
  try {
    const { stdout } = await execFileAsync(python, args, { timeout: 300_000 });
    const meta = JSON.parse(stdout.trim());

    job.status = 'succeeded';
    job.result = {
      outputUrl: `/audio/${outputFilename}`,
      outputPath,
      inputSampleRate: meta.input_sample_rate,
      outputSampleRate: meta.output_sample_rate,
      durationSeconds: meta.duration_seconds,
      fileSizeBytes: meta.file_size_bytes,
      processingTimeMs: Date.now() - t0,
    };
  } catch (err: any) {
    job.status = 'failed';
    job.error = err?.stderr || err?.message || String(err);
  } finally {
    // Clean up uploaded input file
    try {
      if (existsSync(inputPath)) await rm(inputPath);
    } catch {}
  }
}

async function processQueue(): Promise<void> {
  if (isProcessing) return;
  isProcessing = true;

  while (jobQueue.length > 0) {
    const jobId = jobQueue[0];
    const job = activeJobs.get(jobId);

    if (job && job.status === 'queued') {
      try {
        await runUpsample(job);
      } catch (err: any) {
        job.status = 'failed';
        job.error = err?.message || String(err);
      }
    }

    jobQueue.shift();
    jobQueue.forEach((id, i) => {
      const j = activeJobs.get(id);
      if (j) j.queuePosition = i + 1;
    });
  }

  isProcessing = false;
}

export function enqueueUpsample(jobId: string, params: UpsampleParams): void {
  if (jobQueue.length >= 20) throw new Error('Queue is full. Try again shortly.');

  const job: UpsampleJob = {
    jobId,
    params,
    startTime: Date.now(),
    status: 'queued',
    queuePosition: jobQueue.length + 1,
  };

  activeJobs.set(jobId, job);
  jobQueue.push(jobId);
  processQueue().catch(console.error);
}

export function getJobStatus(jobId: string): {
  status: JobStatus;
  queuePosition?: number;
  progress?: number;
  result?: UpsampleResult;
  error?: string;
} {
  const job = activeJobs.get(jobId);
  if (!job) return { status: 'failed', error: 'Job not found' };

  return {
    status: job.status,
    queuePosition: job.queuePosition,
    progress: job.progress,
    result: job.result,
    error: job.error,
  };
}

export function cancelJob(jobId: string): boolean {
  const idx = jobQueue.indexOf(jobId);
  if (idx !== -1) jobQueue.splice(idx, 1);

  const job = activeJobs.get(jobId);
  if (!job) return false;

  if (job.status === 'queued') {
    job.status = 'failed';
    job.error = 'Cancelled';
    // Clean up uploaded file
    try {
      if (existsSync(job.params.inputPath)) rm(job.params.inputPath).catch(() => {});
    } catch {}
  }
  return true;
}

function cleanupOldJobs(): void {
  const cutoff = Date.now() - 3_600_000;
  for (const [id, job] of activeJobs) {
    if (job.startTime < cutoff) activeJobs.delete(id);
  }
}
