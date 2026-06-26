import express from 'express';
import cors from 'cors';
import path from 'path';
import { mkdir } from 'fs/promises';
import { fileURLToPath } from 'url';
import { config } from './config/index.js';
import upsampleRouter from './routes/upsample.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const AUDIO_DIR = path.join(__dirname, '../public/audio');
const UPLOADS_DIR = path.join(__dirname, '../uploads');

await mkdir(AUDIO_DIR, { recursive: true });
await mkdir(UPLOADS_DIR, { recursive: true });

const app = express();

app.use(cors());
app.use(express.json());

// Serve processed audio files
app.use('/audio', express.static(AUDIO_DIR));

// API routes
app.use('/api/upsample', upsampleRouter);

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

app.listen(config.port, () => {
  console.log(`Upsample server running on http://localhost:${config.port}`);
});
