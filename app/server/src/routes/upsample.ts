import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { upload } from '../middleware/upload.js';
import { enqueueUpsample, getJobStatus, cancelJob, UpsampleMethod } from '../services/upsample.js';
import path from 'path';

const router = Router();

const VALID_SAMPLE_RATES = [8000, 16000, 22050, 44100, 48000, 88200, 96000, 176400, 192000];
const VALID_METHODS: UpsampleMethod[] = ['sinc', 'kaiser_best', 'kaiser_fast', 'soxr_hq', 'soxr_vhq'];
const VALID_FORMATS = ['wav', 'flac', 'mp3'];

// POST /api/upsample — upload + enqueue
router.post('/', upload.single('audio'), (req: Request, res: Response) => {
  if (!req.file) {
    res.status(400).json({ error: 'No audio file uploaded' });
    return;
  }

  const targetSampleRate = parseInt(req.body.sampleRate || '44100');
  if (!VALID_SAMPLE_RATES.includes(targetSampleRate)) {
    res.status(400).json({ error: `Invalid sample rate. Allowed: ${VALID_SAMPLE_RATES.join(', ')}` });
    return;
  }

  const method = (req.body.method || 'kaiser_best') as UpsampleMethod;
  if (!VALID_METHODS.includes(method)) {
    res.status(400).json({ error: `Invalid method. Allowed: ${VALID_METHODS.join(', ')}` });
    return;
  }

  const outputFormat = req.body.format || 'wav';
  if (!VALID_FORMATS.includes(outputFormat)) {
    res.status(400).json({ error: `Invalid format. Allowed: ${VALID_FORMATS.join(', ')}` });
    return;
  }

  const normalize = req.body.normalize !== 'false';
  const jobId = uuidv4();

  enqueueUpsample(jobId, {
    inputPath: req.file.path,
    targetSampleRate,
    method,
    outputFormat: outputFormat as 'wav' | 'flac' | 'mp3',
    normalize,
  });

  res.status(202).json({ jobId });
});

// GET /api/upsample/:jobId — poll status
router.get('/:jobId', (req: Request, res: Response) => {
  const { jobId } = req.params;
  if (!jobId.match(/^[\w-]{36}$/)) {
    res.status(400).json({ error: 'Invalid job ID' });
    return;
  }

  const status = getJobStatus(jobId);
  res.json(status);
});

// DELETE /api/upsample/:jobId — cancel queued job
router.delete('/:jobId', (req: Request, res: Response) => {
  const { jobId } = req.params;
  const cancelled = cancelJob(jobId);
  res.json({ cancelled });
});

export default router;
