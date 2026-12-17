"""yt-dlp media extraction service for YouTube, X (Twitter), Instagram, TikTok & more."""

import mimetypes
import re
import shutil
import tempfile
import time
import urllib.request
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional, Tuple
from urllib.parse import quote

import yt_dlp

from server.config import settings
from server.logger import logger
from server.services.ffmpeg_service import probe_media, strip_audio_remux

SAFE_FILENAME_RE = re.compile(r"[^\w\-\.\u0600-\u06FF ]+", re.UNICODE)
AUDIO_ONLY_EXTS = {"m4a", "mp3", "aac", "ogg", "opus", "wav", "flac", "weba"}
VIDEO_CONTAINER_EXTS = {"mp4", "mov", "webm", "mkv"}


def _sanitize_title(raw_title: str, default_stem: str) -> str:
    cleaned = SAFE_FILENAME_RE.sub("", raw_title or "").strip()
    cleaned = re.sub(r"\s+", "_", cleaned)[:72]
    return cleaned if cleaned else default_stem


def _build_format_selector(mode: str, quality: str) -> str:
    if mode == "audio":
        return "bestaudio[ext=m4a]/bestaudio/best*"

    if quality == "max":
        if mode == "mute":
            return (
                "bestvideo[vcodec^=avc1]/bestvideo[vcodec^=h264]/"
                "bestvideo[vcodec!^=av01]/bestvideo*[vcodec^=avc1]/"
                "bestvideo*[vcodec!^=av01]/bestvideo*/best*"
            )
        return (
            "bestvideo[vcodec^=avc1]+bestaudio[ext=m4a]/"
            "bestvideo[vcodec^=avc1]+bestaudio/"
            "bestvideo[ext=mp4][vcodec!^=av01]+bestaudio[ext=m4a]/"
            "bestvideo[vcodec!^=av01]+bestaudio/"
            "best[ext=mp4][vcodec!^=av01]/best[vcodec!^=av01]/"
            "bestvideo*+bestaudio/bestvideo*/best*"
        )

    height = int(quality)
    if mode == "mute":
        return (
            f"bestvideo[height<={height}][vcodec^=avc1]/"
            f"bestvideo[height<={height}][vcodec^=h264]/"
            f"bestvideo[height<={height}][vcodec!^=av01]/"
            f"bestvideo*[height<={height}][vcodec^=avc1]/"
            f"bestvideo*[height<={height}][vcodec!^=av01]/"
            f"bestvideo*[height<={height}]/best*[height<={height}]/"
            "bestvideo*[vcodec^=avc1]/bestvideo*[vcodec!^=av01]/bestvideo*/best*"
        )

    return (
        f"bestvideo[height<={height}][vcodec^=avc1]+bestaudio[ext=m4a]/"
        f"bestvideo[height<={height}][vcodec^=avc1]+bestaudio/"
        f"bestvideo[height<={height}][ext=mp4][vcodec!^=av01]+bestaudio[ext=m4a]/"
        f"bestvideo[height<={height}][vcodec!^=av01]+bestaudio/"
        f"best[height<={height}][ext=mp4][vcodec!^=av01]/best[height<={height}][vcodec!^=av01]/"
        f"bestvideo*[height<={height}]+bestaudio/best*[height<={height}]/"
        "bestvideo[vcodec^=avc1]+bestaudio/bestvideo[vcodec!^=av01]+bestaudio/"
        "bestvideo*+bestaudio/bestvideo*/best*"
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
        "noprogress": True,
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


def _classify_streams(fmt: Dict[str, Any]) -> Tuple[bool, bool]:
    vc = fmt.get("vcodec")
    ac = fmt.get("acodec")
    ext = str(fmt.get("ext") or "").lstrip(".").lower()
    if vc is None and ac is None:
        if ext in AUDIO_ONLY_EXTS:
            return False, True
        return True, True
    has_v = vc is not None and str(vc).lower() != "none"
    has_a = ac is not None and str(ac).lower() != "none"
    if has_v and ac is None and ext in VIDEO_CONTAINER_EXTS:
        has_a = True
    return has_v, has_a


def _vcodec_rank(fmt: Dict[str, Any]) -> int:
    vc = str(fmt.get("vcodec") or "").lower()
    ext = str(fmt.get("ext") or "").lstrip(".").lower()
    if vc.startswith(("avc1", "h264")):
        return 4 if ext == "mp4" else 3
    if vc in ("", "none"):
        return 3 if ext == "mp4" else 2
    if vc.startswith(("vp9", "vp09", "vp8")):
        return 2
    if vc.startswith(("hev1", "hvc1", "hevc")):
        return 1
    if vc.startswith("av01"):
        return 0
    return 2


def _acodec_rank(fmt: Dict[str, Any]) -> int:
    ac = str(fmt.get("acodec") or "").lower()
    ext = str(fmt.get("ext") or "").lstrip(".").lower()
    if ext == "m4a" or ac.startswith("mp4a"):
        return 3
    if ext == "mp3" or ac.startswith("mp3"):
        return 2
    return 1


def _pick_best_video(pool: List[Dict[str, Any]], target_height: Optional[int]) -> Optional[Dict[str, Any]]:
    if not pool:
        return None
    non_av1 = [f for f in pool if _vcodec_rank(f) > 0]
    usable = non_av1 if non_av1 else pool
    if target_height is not None:
        within = [f for f in usable if (f.get("height") or 0) <= target_height]
        if within:
            usable = within
    return max(
        usable,
        key=lambda f: (
            1 if _vcodec_rank(f) >= 3 else 0,
            int(f.get("height") or 0),
            _vcodec_rank(f),
            float(f.get("tbr") or f.get("vbr") or 0.0),
            int(f.get("filesize") or f.get("filesize_approx") or 0),
        ),
    )


def _pick_best_audio(pool: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not pool:
        return None
    return max(
        pool,
        key=lambda f: (
            _acodec_rank(f),
            float(f.get("abr") or f.get("tbr") or 0.0),
            int(f.get("filesize") or f.get("filesize_approx") or 0),
        ),
    )


def _select_stateless_http_format(
    info: Dict[str, Any],
    mode: str,
    quality: str,
    stream_part: str,
) -> Tuple[Dict[str, Any], bool, bool]:
    """Selects a direct HTTP(S) stream without requiring server-side ffmpeg.

    Returns (chosen_format, needs_companion_audio, is_already_final_for_mode).
    """
    raw_formats = info.get("formats") or []
    direct_formats: List[Dict[str, Any]] = []
    for f in raw_formats:
        f_url = f.get("url")
        proto = str(f.get("protocol") or "").lower()
        ext = str(f.get("ext") or "").lstrip(".").lower()
        note = str(f.get("format_note") or "").lower()
        if not f_url or proto not in ("https", "http"):
            continue
        if ext == "mhtml" or "storyboard" in note or f.get("fragments"):
            continue
        direct_formats.append(f)

    if not direct_formats and info.get("url"):
        proto = str(info.get("protocol") or "https").lower()
        if proto in ("https", "http"):
            direct_formats = [info]

    if not direct_formats:
        raise RuntimeError(
            "This link only exposes segmented HLS/DASH streams requiring native FFmpeg."
        )

    muxed_http: List[Dict[str, Any]] = []
    video_http: List[Dict[str, Any]] = []
    audio_http: List[Dict[str, Any]] = []

    for f in direct_formats:
        has_v, has_a = _classify_streams(f)
        if has_v and has_a:
            muxed_http.append(f)
        elif has_v:
            video_http.append(f)
        elif has_a:
            audio_http.append(f)

    target_height = None if quality == "max" else int(quality)

    if mode == "audio" or stream_part == "audio":
        chosen = _pick_best_audio(audio_http) or _pick_best_video(muxed_http, target_height)
        if not chosen:
            raise RuntimeError("No audio stream is available for this URL.")
        ext = str(chosen.get("ext") or "").lstrip(".").lower()
        return chosen, False, (ext == "mp3" and chosen in audio_http)

    if mode == "mute":
        chosen_vo = _pick_best_video(video_http, target_height)
        chosen_mx = _pick_best_video(muxed_http, target_height)
        if chosen_vo and (not chosen_mx or (chosen_vo.get("height") or 0) >= (chosen_mx.get("height") or 0)):
            ext = str(chosen_vo.get("ext") or "").lstrip(".").lower()
            return chosen_vo, False, (ext == "mp4")
        if chosen_mx:
            return chosen_mx, False, False
        if chosen_vo:
            ext = str(chosen_vo.get("ext") or "").lstrip(".").lower()
            return chosen_vo, False, (ext == "mp4")
        raise RuntimeError("No video stream is available for this URL.")

    if stream_part == "video":
        chosen = _pick_best_video(video_http, target_height) or _pick_best_video(muxed_http, target_height)
        if not chosen:
            raise RuntimeError("No video stream is available for this URL.")
        return chosen, False, False

    # mode == "auto" and stream_part == "full"
    best_muxed = _pick_best_video(muxed_http, target_height)
    best_video = _pick_best_video(video_http, target_height)
    best_audio = _pick_best_audio(audio_http)

    if best_video and best_audio:
        muxed_h = int(best_muxed.get("height") or 0) if best_muxed else 0
        video_h = int(best_video.get("height") or 0)
        if not best_muxed or video_h > muxed_h:
            return best_video, True, False

    if best_muxed:
        return best_muxed, False, True
    if best_video:
        return best_video, False, True
    if best_audio:
        return best_audio, False, True

    raise RuntimeError("No downloadable media stream could be resolved for this URL.")


def _open_native_ffmpeg_stream(url: str, mode: str, quality: str) -> Tuple[Iterator[bytes], Dict[str, str], str]:
    """Acquires & muxes adaptive/HLS/DASH streams via native FFmpeg into an ephemeral directory and streams it."""
    tmp_dir = Path(tempfile.mkdtemp(prefix="ssk_fetch_"))
    try:
        acquired = acquire_social_url(url, tmp_dir, mode, quality)
        src_path = Path(acquired["source_path"])
        mime, _ = mimetypes.guess_type(src_path.name)
        content_type = mime or ("audio/mpeg" if mode == "audio" else "video/mp4")
        f_handle = src_path.open("rb")
    except Exception:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        raise

    resp_headers: Dict[str, str] = {
        "X-Media-Title": quote(acquired["title"]),
        "X-Media-Platform": quote(acquired["platform"]),
        "X-Media-Filename": quote(acquired["filename"]),
        "X-Media-Muxed": "1",
        "X-Media-Needs-Audio": "0",
        "Content-Length": str(acquired["size"]),
        "Cache-Control": "no-store",
    }

    def _file_iter() -> Iterator[bytes]:
        try:
            while True:
                chunk = f_handle.read(65536)
                if not chunk:
                    break
                yield chunk
        finally:
            try:
                f_handle.close()
            except Exception:
                pass
            shutil.rmtree(tmp_dir, ignore_errors=True)

    return _file_iter(), resp_headers, content_type


def open_stateless_social_stream(
    url: str,
    mode: str,
    quality: str,
    stream_part: str = "full",
) -> Tuple[Iterator[bytes], Dict[str, str], str]:
    """Resolves a social stream via native FFmpeg when available, or direct HTTP stream(s) on Serverless."""
    has_native_ffmpeg = bool(
        shutil.which(settings.FFMPEG_BINARY) and shutil.which(settings.FFPROBE_BINARY)
    )
    if stream_part == "full" and has_native_ffmpeg:
        return _open_native_ffmpeg_stream(url, mode, quality)

    ydl_opts: Dict[str, Any] = {
        "format": "best/bestvideo*/bestaudio*",
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "cachedir": False,
        "socket_timeout": settings.YTDLP_SOCKET_TIMEOUT,
    }

    logger.info(
        "Resolving stateless social stream via yt-dlp",
        extra={"context": {"url": url, "mode": mode, "quality": quality, "part": stream_part}},
    )

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
            if info and "entries" in info and info["entries"]:
                info = next((e for e in info["entries"] if e), info)
    except yt_dlp.utils.DownloadError as exc:
        msg = re.sub(r"\x1b\[[0-9;]*m", "", str(exc)).strip()
        logger.error("yt-dlp stateless extraction error", extra={"context": {"url": url, "error": msg}})
        if "not a bot" in msg.lower() or "sign in to confirm" in msg.lower():
            raise RuntimeError(
                "YouTube blocked this cloud datacenter IP (bot check). "
                "X, Instagram, TikTok, Reddit, Vimeo, and Local Device File work directly on Vercel."
            ) from exc
        raise RuntimeError(msg) from exc

    if not info:
        raise RuntimeError("Unable to resolve media metadata from the provided URL.")

    chosen, needs_audio, is_muxed_final = _select_stateless_http_format(info, mode, quality, stream_part)
    direct_url = chosen.get("url")
    if not direct_url:
        raise RuntimeError("No direct HTTP media stream could be extracted for this URL.")

    req_headers: Dict[str, str] = dict(info.get("http_headers") or {})
    req_headers.update(chosen.get("http_headers") or {})
    default_ext = "m4a" if (mode == "audio" or stream_part == "audio") else "mp4"
    ext = str(chosen.get("ext") or default_ext).lstrip(".").lower()

    title = info.get("title") or "social_media"
    platform = info.get("extractor_key") or "Web"
    safe_stem = _sanitize_title(title, settings.OUTPUT_FILE_PREFIX)
    filename = f"{safe_stem}.{ext}"

    upstream_req = urllib.request.Request(direct_url, headers=req_headers)
    upstream_resp = urllib.request.urlopen(upstream_req, timeout=settings.YTDLP_SOCKET_TIMEOUT)
    fallback_mime = "audio/mp4" if (mode == "audio" or stream_part == "audio") else "video/mp4"
    content_type = upstream_resp.headers.get("Content-Type") or fallback_mime
    content_len = upstream_resp.headers.get("Content-Length")

    resp_headers: Dict[str, str] = {
        "X-Media-Title": quote(title),
        "X-Media-Platform": quote(platform),
        "X-Media-Filename": quote(filename),
        "X-Media-Muxed": "1" if is_muxed_final else "0",
        "X-Media-Needs-Audio": "1" if needs_audio else "0",
        "Cache-Control": "no-store",
    }
    if content_len and content_len.isdigit():
        resp_headers["Content-Length"] = content_len

    def _chunk_iter() -> Iterator[bytes]:
        try:
            while True:
                chunk = upstream_resp.read(65536)
                if not chunk:
                    break
                yield chunk
        finally:
            try:
                upstream_resp.close()
            except Exception:
                pass

    return _chunk_iter(), resp_headers, content_type
