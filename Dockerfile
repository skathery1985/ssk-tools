FROM python:3.11-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY index.html ./
COPY config ./config
COPY assets ./assets
COPY shared ./shared
COPY apps ./apps
COPY server ./server

ENV APP_HOST=0.0.0.0 \
    APP_PORT=8000 \
    CORS_ALLOWED_ORIGINS=* \
    LOG_DIR=/app/logs \
    LOG_FILENAME=ssk-labs.log \
    LOG_LEVEL=INFO \
    LOG_MAX_BYTES=10485760 \
    LOG_BACKUP_COUNT=5 \
    MEDIA_TEMP_DIR=/tmp/ssk_media_workspace \
    MEDIA_JOB_TTL_SECONDS=3600 \
    MEDIA_MAX_UPLOAD_MB=512 \
    FFMPEG_BINARY=ffmpeg \
    FFPROBE_BINARY=ffprobe \
    YTDLP_SOCKET_TIMEOUT=30 \
    OUTPUT_FILE_PREFIX=SSK-MEDIA \
    OIDC_HTTP_TIMEOUT=15

EXPOSE 8000

CMD ["python", "-m", "server.main"]
