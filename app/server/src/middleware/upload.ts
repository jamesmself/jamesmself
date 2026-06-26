import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPLOADS_DIR = path.join(__dirname, '../../uploads');

export const upload = multer({
  dest: UPLOADS_DIR,
  limits: { fileSize: config.upload.maxSizeMb * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (config.upload.allowedTypes.includes(file.mimetype) || file.originalname.match(/\.(mp3|wav|flac|ogg)$/i)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype}`));
    }
  },
});
