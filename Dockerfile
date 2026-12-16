FROM python:3.11-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd -m -u 1000 appuser

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=1000:1000 index.html ./
COPY --chown=1000:1000 config ./config
COPY --chown=1000:1000 assets ./assets
COPY --chown=1000:1000 shared ./shared
COPY --chown=1000:1000 apps ./apps
COPY --chown=1000:1000 server ./server

RUN mkdir -p /app/logs /tmp/ssk_media_workspace \
    && chown -R 1000:1000 /app /tmp/ssk_media_workspace

ENV HOME=/home/appuser \
    APP_HOST=0.0.0.0 \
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

USER 1000
EXPOSE 8000

CMD ["python", "-m", "server.main"]
