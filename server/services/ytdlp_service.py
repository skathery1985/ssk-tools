"""yt-dlp media extraction service for YouTube, X (Twitter), Instagram, TikTok & more."""

import re
import shutil
import time
from pathlib import Path
from typing import Any, Dict

import yt_dlp

from server.config import settings
from server.logger import logger
from server.services.ffmpeg_service import probe_media, strip_audio_remux

SAFE_FILENAME_RE = re.compile(r"[^\w\-\.\u0600-\u06FF ]+", re.UNICODE)


def _sanitize_title(raw_title: str, default_stem: str) -> str:
    cleaned = SAFE_FILENAME_RE.sub("", raw_title or "").strip()
    cleaned = re.sub(r"\s+", "_", cleaned)[:72]
    return cleaned if cleaned else default_stem


def _build_format_selector(mode: str, quality: str) -> str:
    if mode == "audio":
        return "bestaudio/best"

    if quality == "max":
        if mode == "mute":
            return "bestvideo[vcodec^=avc1]/bestvideo[ext=mp4]/bestvideo/best"
        return (
            "bestvideo[vcodec^=avc1]+bestaudio[ext=m4a]/"
            "bestvideo[ext=mp4]+bestaudio[ext=m4a]/"
            "bestvideo+bestaudio/best[ext=mp4]/best"
        )

    height = int(quality)
    if mode == "mute":
        return (
            f"bestvideo[height<={height}][vcodec^=avc1]/"
            f"bestvideo[height<={height}][ext=mp4]/"
            f"bestvideo[height<={height}]/best[height<={height}]/best"
        )

    return (
        f"bestvideo[height<={height}][vcodec^=avc1]+bestaudio[ext=m4a]/"
        f"bestvideo[height<={height}][ext=mp4]+bestaudio[ext=m4a]/"
        f"bestvideo[height<={height}]+bestaudio/"
        f"best[height<={height}][ext=mp4]/best[height<={height}]/best"
    )


def acquire_social_url(url: str, job_dir: Path, mode: str, quality: str) -> Dict[str, Any]:
    """Downloads a social media video or audio track via yt-dlp into job_dir."""
    t0 = time.perf_counter()
    ffmpeg_loc = shutil.which(settings.FFMPEG_BINARY)

    ydl_opts: Dict[str, Any] = {
        "format": _build_format_selector(mode, quality),
        "outtmpl": str(job_dir / "source.%(ext)s"),
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "cachedir": False,
        "socket_timeout": settings.YTDLP_SOCKET_TIMEOUT,
        "restrictfilenames": False,
    }

    if ffmpeg_loc:
        ydl_opts["ffmpeg_location"] = str(Path(ffmpeg_loc).parent)

    if mode == "audio":
        ydl_opts["postprocessors"] = [
            {
                "key": "FFmpegExtractAudio",
                "preferredcodec": "mp3",
                "preferredquality": "320",
            }
        ]
    else:
        ydl_opts["merge_output_format"] = "mp4"

    logger.info(
        "Acquiring social media URL via yt-dlp",
        extra={"context": {"url": url, "mode": mode, "quality": quality}},
    )

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=True)
            if info and "entries" in info and info["entries"]:
                info = next((e for e in info["entries"] if e), info)
    except yt_dlp.utils.DownloadError as exc:
        msg = re.sub(r"\x1b\[[0-9;]*m", "", str(exc)).strip()
        logger.error(
            "yt-dlp download error",
            extra={"context": {"url": url, "error": msg}},
        )
        raise RuntimeError(msg) from exc

    # Locate the downloaded source file in job_dir
    candidates = [p for p in job_dir.glob("source.*") if p.is_file() and p.suffix.lower() != ".part"]
    if not candidates:
        raise RuntimeError("yt-dlp finished without producing a media file.")

    source_file = max(candidates, key=lambda p: p.stat().st_size)

    # If user requested 'mute' and the platform only served a muxed video+audio stream, strip audio cleanly
    probed = probe_media(source_file)
    if mode == "mute" and probed["has_video"] and probed["has_audio"]:
        muted_target = job_dir / f"source_muted{source_file.suffix}"
        strip_audio_remux(source_file, muted_target)
        source_file.unlink(missing_ok=True)
        muted_target.rename(source_file)
        probed = probe_media(source_file)

    title = (info or {}).get("title") or "social_media"
    platform = (info or {}).get("extractor_key") or "Web"
    safe_stem = _sanitize_title(title, settings.OUTPUT_FILE_PREFIX)
    ext = source_file.suffix.lstrip(".").lower()
    display_filename = f"{safe_stem}.{ext}"
    file_size = source_file.stat().st_size
    elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)

    logger.info(
        "Acquired social media stream successfully",
        extra={
            "context": {
                "platform": platform,
                "title": title,
                "filename": display_filename,
                "size_bytes": file_size,
                "elapsed_ms": elapsed_ms,
            }
        },
    )

    return {
        "source_path": str(source_file),
        "filename": display_filename,
        "title": title,
        "platform": platform,
        "size": file_size,
        **probed,
    }
