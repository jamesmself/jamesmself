import { existsSync } from 'fs';
import { mkdir } from 'fs/promises';
import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolvePythonPath } from './acestep.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ---------------------------------------------------------------------------
// LTX Director model paths
// ---------------------------------------------------------------------------

function resolveLtxDirectorPath(): string {
  const envPath = process.env.LTX_DIRECTOR_PATH;
  if (envPath) {
    return path.isAbsolute(envPath) ? envPath : path.resolve(process.cwd(), envPath);
  }
  // Default: sibling directory next to ACE-Step-1.5
  return path.resolve(__dirname, '../../../LTX-Director');
}

export const LTX_DIRECTOR_DIR = resolveLtxDirectorPath();

// HuggingFace repository for LTX Director / LTX-Video
const LTX_HF_REPO = 'Lightricks/LTX-Video';

// ---------------------------------------------------------------------------
// Required files
// ---------------------------------------------------------------------------

/**
 * All files that must be present for LTX Director to run.
 * Paths are relative to LTX_DIRECTOR_DIR/models/.
 */
export const LTX_REQUIRED_FILES: Array<{ path: string; description: string }> = [
  // Main transformer / DiT weights
  { path: 'ltxv-13b-0.9.7-distilled.safetensors',        description: 'LTX-Video 13B distilled DiT weights' },
  { path: 'ltxv-13b-0.9.7-distilled-fp8.safetensors',    description: 'LTX-Video 13B distilled weights (fp8, lower VRAM)' },

  // VAE
  { path: 'vae/vae_diffusion_pytorch_model.safetensors',  description: 'Spatial VAE weights' },
  { path: 'vae/config.json',                              description: 'VAE config' },

  // Text encoder (T5-XXL)
  { path: 'text_encoder/model.safetensors.index.json',    description: 'T5-XXL encoder shard index' },
  { path: 'text_encoder/config.json',                     description: 'T5-XXL encoder config' },

  // Tokenizer
  { path: 'tokenizer/tokenizer.json',                     description: 'T5 tokenizer vocab' },
  { path: 'tokenizer/tokenizer_config.json',              description: 'T5 tokenizer config' },
  { path: 'tokenizer/special_tokens_map.json',            description: 'T5 tokenizer special tokens' },

  // Scheduler
  { path: 'scheduler/scheduler_config.json',              description: 'Flow-matching scheduler config' },

  // Pipeline config
  { path: 'model_index.json',                             description: 'Diffusers pipeline index' },
];

// ---------------------------------------------------------------------------
// Download helpers
// ---------------------------------------------------------------------------

/**
 * Return the absolute paths of LTX Director model files.
 */
export function getLtxFilePaths(): Array<{ absolutePath: string; relativePath: string; description: string; exists: boolean }> {
  const modelsDir = path.join(LTX_DIRECTOR_DIR, 'models');
  return LTX_REQUIRED_FILES.map(f => {
    const absolutePath = path.join(modelsDir, f.path);
    return {
      absolutePath,
      relativePath: f.path,
      description: f.description,
      exists: existsSync(absolutePath),
    };
  });
}

/**
 * Download all LTX Director model files from HuggingFace.
 * Uses huggingface_hub CLI (same approach as ACE-Step model download).
 */
export async function downloadLtxDirectorFiles(
  baseDir: string = LTX_DIRECTOR_DIR,
  onProgress?: (message: string) => void,
): Promise<void> {
  const modelsDir = path.join(baseDir, 'models');
  await mkdir(modelsDir, { recursive: true });

  const log = (msg: string) => {
    console.log(msg);
    onProgress?.(msg);
  };

  log(`[LTX Director] Downloading model files from '${LTX_HF_REPO}' to '${modelsDir}'...`);

  const pythonPath = resolvePythonPath(baseDir);
  const env = {
    ...process.env,
    HF_HUB_ENABLE_HF_TRANSFER: '1',
    PYTHONIOENCODING: 'utf-8',
  };

  // Download the full repo snapshot into the models directory
  execSync(
    `"${pythonPath}" -m huggingface_hub.commands.huggingface_cli download ${LTX_HF_REPO} --local-dir "${modelsDir}"`,
    { stdio: 'inherit', timeout: 7_200_000, env },
  );

  log('[LTX Director] Download complete.');
}

/**
 * Check whether all required LTX Director files are present.
 */
export function isLtxDirectorReady(baseDir: string = LTX_DIRECTOR_DIR): boolean {
  const modelsDir = path.join(baseDir, 'models');
  return LTX_REQUIRED_FILES.every(f => existsSync(path.join(modelsDir, f.path)));
}

/**
 * Ensure LTX Director files are downloaded; skips if already on disk.
 */
export async function ensureLtxDirectorDownloaded(
  baseDir: string = LTX_DIRECTOR_DIR,
  onProgress?: (message: string) => void,
): Promise<void> {
  if (isLtxDirectorReady(baseDir)) {
    console.log('[LTX Director] All model files already present — skipping download.');
    return;
  }
  await downloadLtxDirectorFiles(baseDir, onProgress);
}
