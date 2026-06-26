export const config = {
  port: parseInt(process.env.PORT || '3001'),
  acestep: {
    apiUrl: process.env.ACESTEP_API_URL || 'http://localhost:7860',
  },
  upload: {
    maxSizeMb: parseInt(process.env.UPLOAD_MAX_SIZE_MB || '200'),
    allowedTypes: ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/flac', 'audio/ogg', 'audio/x-wav', 'audio/x-flac'],
  },
};
