FROM node:20-slim AS base
WORKDIR /app

# Python deps for upsampling script
RUN apt-get update && apt-get install -y python3 python3-pip ffmpeg && \
    pip3 install --no-cache-dir soundfile resampy soxr numpy pydub --break-system-packages && \
    apt-get clean && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --omit=dev

COPY tsconfig.json ./
COPY src/ ./src/
COPY scripts/ ./scripts/
RUN npm run build

ENV NODE_ENV=production PORT=3001
EXPOSE 3001
CMD ["node", "dist/index.js"]
