# Upsample — Open-Source Audio Super Resolution

A web app for upsampling audio files to higher sample rates using high-quality algorithms.

## Features

- Drag-and-drop audio upload (MP3, WAV, FLAC, OGG)
- Multiple resampling algorithms: Kaiser Best, Kaiser Fast, SoXR HQ/VHQ, Sinc
- Target sample rates from 8 kHz up to 192 kHz
- Output formats: WAV (lossless), FLAC, MP3 320k
- Optional peak normalization
- Job queue with real-time status polling
- Before/after audio comparison player

## Stack

| Layer | Tech |
|---|---|
| Frontend | React 18 + TypeScript + Vite |
| Backend | Express + TypeScript (ESM) |
| Processing | Python: `soundfile`, `resampy`, `soxr` |
| Packaging | Docker Compose |

## Quick Start

### Development

**Prerequisites:** Node 20+, Python 3.10+, ffmpeg

```bash
# Install Python deps
pip install soundfile resampy soxr numpy pydub

# Start backend
cd app/server
npm install
npm run dev

# Start frontend (new terminal)
cd app/client
npm install
npm run dev
```

Open http://localhost:5173

### Docker

```bash
cd app
docker compose up --build
```

Open http://localhost

## API

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/upsample` | Upload audio + start job |
| `GET` | `/api/upsample/:jobId` | Poll job status |
| `DELETE` | `/api/upsample/:jobId` | Cancel queued job |
| `GET` | `/audio/:filename` | Download processed file |

### POST `/api/upsample`

Form fields:

| Field | Type | Default | Description |
|---|---|---|---|
| `audio` | file | required | Input audio file |
| `sampleRate` | number | `44100` | Target sample rate (Hz) |
| `method` | string | `kaiser_best` | Resampling algorithm |
| `format` | string | `wav` | Output format |
| `normalize` | boolean | `true` | Peak normalize to 0.9 |

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3001` | Server port |
| `PYTHON_PATH` | auto-detected | Path to Python executable |
| `UPLOAD_MAX_SIZE_MB` | `200` | Max upload size |

## License

MIT
