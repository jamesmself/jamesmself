import { useState, useRef, useEffect, useCallback } from 'react';
import { DropZone } from './components/DropZone.tsx';
import { AudioPlayer } from './components/AudioPlayer.tsx';
import './App.css';

const API = '/api/upsample';

const SAMPLE_RATES = [
  { label: '8 kHz (telephone)', value: 8000 },
  { label: '16 kHz (voice)', value: 16000 },
  { label: '22.05 kHz (standard)', value: 22050 },
  { label: '44.1 kHz (CD)', value: 44100 },
  { label: '48 kHz (broadcast)', value: 48000 },
  { label: '88.2 kHz (hi-res)', value: 88200 },
  { label: '96 kHz (hi-res)', value: 96000 },
  { label: '192 kHz (studio)', value: 192000 },
];

const METHODS = [
  { label: 'Kaiser Best (recommended)', value: 'kaiser_best' },
  { label: 'Kaiser Fast', value: 'kaiser_fast' },
  { label: 'SoXR HQ', value: 'soxr_hq' },
  { label: 'SoXR VHQ', value: 'soxr_vhq' },
  { label: 'Sinc', value: 'sinc' },
];

const FORMATS = [
  { label: 'WAV (lossless)', value: 'wav' },
  { label: 'FLAC (lossless compressed)', value: 'flac' },
  { label: 'MP3 320k', value: 'mp3' },
];

type Phase = 'idle' | 'uploading' | 'processing' | 'done' | 'error';

interface JobResult {
  outputUrl: string;
  inputSampleRate: number;
  outputSampleRate: number;
  durationSeconds: number;
  fileSizeBytes: number;
  processingTimeMs: number;
}

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sampleRate, setSampleRate] = useState(44100);
  const [method, setMethod] = useState('kaiser_best');
  const [format, setFormat] = useState('wav');
  const [normalize, setNormalize] = useState(true);

  const [phase, setPhase] = useState<Phase>('idle');
  const [jobId, setJobId] = useState<string | null>(null);
  const [queuePos, setQueuePos] = useState<number | null>(null);
  const [result, setResult] = useState<JobResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPoll = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = null;
  }, []);

  const handleFile = useCallback((f: File) => {
    setFile(f);
    setResult(null);
    setPhase('idle');
    setErrorMsg('');
    const url = URL.createObjectURL(f);
    setPreviewUrl(prev => { if (prev) URL.revokeObjectURL(prev); return url; });
  }, []);

  const poll = useCallback((id: string) => {
    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`${API}/${id}`);
        const data = await res.json();
        if (data.status === 'queued') {
          setQueuePos(data.queuePosition ?? null);
        } else if (data.status === 'running') {
          setQueuePos(null);
          setPhase('processing');
        } else if (data.status === 'succeeded') {
          stopPoll();
          setResult(data.result);
          setPhase('done');
        } else if (data.status === 'failed') {
          stopPoll();
          setErrorMsg(data.error || 'Processing failed');
          setPhase('error');
        }
      } catch {
        stopPoll();
        setErrorMsg('Lost connection to server');
        setPhase('error');
      }
    }, 1500);
  }, [stopPoll]);

  const handleSubmit = useCallback(async () => {
    if (!file) return;
    stopPoll();
    setPhase('uploading');
    setErrorMsg('');
    setResult(null);
    setQueuePos(null);

    const form = new FormData();
    form.append('audio', file);
    form.append('sampleRate', String(sampleRate));
    form.append('method', method);
    form.append('format', format);
    form.append('normalize', String(normalize));

    try {
      const res = await fetch(API, { method: 'POST', body: form });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(err.error || res.statusText);
      }
      const { jobId: id } = await res.json();
      setJobId(id);
      setPhase('processing');
      poll(id);
    } catch (err: any) {
      setErrorMsg(err.message || 'Upload failed');
      setPhase('error');
    }
  }, [file, format, method, normalize, poll, sampleRate, stopPoll]);

  useEffect(() => () => stopPoll(), [stopPoll]);

  const canSubmit = !!file && (phase === 'idle' || phase === 'done' || phase === 'error');
  const busy = phase === 'uploading' || phase === 'processing';

  function formatBytes(b: number) {
    if (b < 1024) return `${b} B`;
    if (b < 1024 ** 2) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / 1024 ** 2).toFixed(1)} MB`;
  }

  function formatSr(hz: number) {
    return hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`;
  }

  return (
    <div className="layout">
      <header className="header">
        <div className="logo">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
            <polyline points="17 6 23 6 23 12" />
          </svg>
          <span>Upsample</span>
        </div>
        <span className="header-sub">Open-source audio super resolution</span>
      </header>

      <main className="main">
        <section className="card">
          <DropZone onFile={handleFile} disabled={busy} />
          {file && (
            <p className="file-info">
              <strong>{file.name}</strong> &nbsp;·&nbsp; {formatBytes(file.size)}
            </p>
          )}
          {previewUrl && (
            <AudioPlayer src={previewUrl} label="Original" />
          )}
        </section>

        <section className="card settings-card">
          <h2 className="section-title">Settings</h2>

          <label className="field">
            <span>Target sample rate</span>
            <select value={sampleRate} onChange={e => setSampleRate(Number(e.target.value))}>
              {SAMPLE_RATES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>

          <label className="field">
            <span>Resampling method</span>
            <select value={method} onChange={e => setMethod(e.target.value)}>
              {METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </label>

          <label className="field">
            <span>Output format</span>
            <select value={format} onChange={e => setFormat(e.target.value)}>
              {FORMATS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
          </label>

          <label className="field field-check">
            <input type="checkbox" checked={normalize} onChange={e => setNormalize(e.target.checked)} />
            <span>Normalize output (peak 0.9)</span>
          </label>

          <button className="btn-primary" onClick={handleSubmit} disabled={!canSubmit || busy}>
            {phase === 'uploading' ? 'Uploading…' : phase === 'processing' ? 'Processing…' : 'Upsample'}
          </button>
        </section>

        {busy && (
          <section className="card status-card">
            <div className="spinner" />
            {phase === 'uploading' && <p>Uploading file…</p>}
            {phase === 'processing' && queuePos != null && (
              <p>Queued — position {queuePos}</p>
            )}
            {phase === 'processing' && queuePos == null && (
              <p>Processing audio…</p>
            )}
          </section>
        )}

        {phase === 'error' && (
          <section className="card error-card">
            <strong>Error</strong>
            <p>{errorMsg}</p>
            <button className="btn-secondary" onClick={() => setPhase('idle')}>Dismiss</button>
          </section>
        )}

        {phase === 'done' && result && (
          <section className="card result-card">
            <h2 className="section-title">Result</h2>
            <AudioPlayer src={result.outputUrl} label="Upsampled" />

            <div className="meta-grid">
              <div className="meta-item">
                <span className="meta-label">Input</span>
                <span className="meta-value">{formatSr(result.inputSampleRate)}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Output</span>
                <span className="meta-value">{formatSr(result.outputSampleRate)}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Duration</span>
                <span className="meta-value">{result.durationSeconds.toFixed(1)} s</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">File size</span>
                <span className="meta-value">{formatBytes(result.fileSizeBytes)}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Processing time</span>
                <span className="meta-value">{(result.processingTimeMs / 1000).toFixed(1)} s</span>
              </div>
            </div>

            <a className="btn-download" href={result.outputUrl} download>
              Download
            </a>
          </section>
        )}
      </main>

      <footer className="footer">
        <a href="https://github.com/jamesmself/jamesmself" target="_blank" rel="noopener noreferrer">
          View on GitHub
        </a>
      </footer>
    </div>
  );
}
