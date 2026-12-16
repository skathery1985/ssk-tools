FROM python:3.11-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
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

CMD ["python", "-m", "server.main"]
