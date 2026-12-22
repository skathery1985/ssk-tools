"""FastAPI router for Media Studio (/api/media/*)."""

import asyncio
import mimetypes
import uuid
from pathlib import Path
from typing import Literal, Optional
from urllib.parse import quote

from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field, HttpUrl

from server.config import settings
from server.logger import logger
from server.services.ffmpeg_service import TranscodeParams, probe_media, process_media
from server.services.storage_service import create_job_dir, read_job_meta, resolve_job_dir, write_job_meta
from server.services.ytdlp_service import acquire_social_url, open_stateless_social_stream

router = APIRouter(prefix="/api/media", tags=["media"])

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif"}


class AcquireUrlRequest(BaseModel):
    url: HttpUrl
    mode: Literal["auto", "audio", "mute"]
    quality: Literal["max", "2160", "1440", "1080", "720", "480", "360"]
    stream_part: Literal["full", "video", "audio"] = "full"


class ProcessMediaRequest(BaseModel):
    job_id: str = Field(..., min_length=32, max_length=32)
    trim_start: float = Field(..., ge=0.0)
    trim_end: float = Field(..., gt=0.0)
    crop_enabled: bool
    crop_x: int = Field(0, ge=0)
    crop_y: int = Field(0, ge=0)
    crop_w: int = Field(0, ge=0)
    crop_h: int = Field(0, ge=0)
    chroma_enabled: bool = False
    chroma_key_color: str = "#00b140"
    chroma_similarity: float = Field(0.20, ge=0.01, le=1.0)
    chroma_blend: float = Field(0.06, ge=0.0, le=1.0)
    chroma_despill: bool = True
    chroma_bg_mode: Literal["color", "media"] = "color"
    chroma_bg_color: str = "#141413"
    chroma_bg_blur: int = Field(0, ge=0, le=40)
    chroma_bg_asset_id: Optional[str] = None
    watermark_enabled: bool = False
    watermark_asset_id: Optional[str] = None
    watermark_x_norm: float = Field(0.0, ge=0.0, le=1.0)
    watermark_y_norm: float = Field(0.0, ge=0.0, le=1.0)
    watermark_scale: float = Field(0.22, ge=0.03, le=0.95)
    watermark_opacity: float = Field(0.85, ge=0.05, le=1.0)
    output_format: Literal["mp4", "mp3", "gif"]
    resolution: Literal["original", "2160", "1440", "1080", "720", "480", "360"]
    crf: int = Field(..., ge=10, le=40)
    preset: Literal["ultrafast", "superfast", "veryfast", "faster", "fast", "medium"]
    speed: float = Field(..., ge=0.25, le=4.0)
    gif_fps: int = Field(..., ge=5, le=30)
    gif_width: int = Field(..., ge=160, le=1280)
    mute: bool
    volume: int = Field(..., ge=10, le=300)
    fade_in: float = Field(..., ge=0.0, le=15.0)
    fade_out: float = Field(..., ge=0.0, le=15.0)
    mp3_bitrate: Literal[128, 192, 256, 320]


def _format_source_response(job_id: str, meta: dict) -> dict:
    return {
        "jobId": job_id,
        "title": meta["title"],
        "platform": meta["platform"],
        "filename": meta["filename"],
        "size": meta["size"],
        "duration": meta["duration"],
        "width": meta["width"],
        "height": meta["height"],
        "hasVideo": meta["has_video"],
        "hasAudio": meta["has_audio"],
        "streamUrl": f"/api/media/source/{job_id}",
        "downloadUrl": f"/api/media/source/{job_id}?download=1",
    }


def _content_disposition(filename: str) -> str:
    ascii_safe = filename.encode("ascii", "ignore").decode("ascii") or "media"
    encoded = quote(filename)
    return f"attachment; filename=\"{ascii_safe}\"; filename*=UTF-8''{encoded}"


@router.post("/fetch-social")
async def fetch_social_stateless(req: AcquireUrlRequest) -> StreamingResponse:
    """Stateless social media stream proxy compatible with browser-side ffmpeg.wasm & Vercel."""
    try:
        chunk_iter, headers, media_type = await asyncio.to_thread(
            open_stateless_social_stream,
            str(req.url),
            req.mode,
            req.quality,
            req.stream_part,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return StreamingResponse(chunk_iter, media_type=media_type, headers=headers)


@router.post("/acquire-url")
async def acquire_from_url(req: AcquireUrlRequest) -> dict:
    job_id, job_dir = create_job_dir()
    try:
        acquired = await asyncio.to_thread(
            acquire_social_url,
            str(req.url),
            job_dir,
            req.mode,
            req.quality,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    meta = {**acquired, "outputs": {}, "assets": {}}
    write_job_meta(job_id, meta)
    return _format_source_response(job_id, meta)


@router.post("/upload")
async def upload_local_media(file: UploadFile = File(...)) -> dict:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Uploaded file has no filename.")

    max_bytes = settings.MEDIA_MAX_UPLOAD_MB * 1024 * 1024
    job_id, job_dir = create_job_dir()
    suffix = Path(file.filename).suffix.lower() or ".bin"
    dest_path = job_dir / f"source{suffix}"

    written = 0
    try:
        with dest_path.open("wb") as out_f:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                written += len(chunk)
                if written > max_bytes:
                    raise HTTPException(
                        status_code=413,
                        detail=f"File exceeds {settings.MEDIA_MAX_UPLOAD_MB} MB upload limit.",
                    )
                out_f.write(chunk)

        probed = await asyncio.to_thread(probe_media, dest_path)
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(
            "Local media upload validation failed",
            extra={"context": {"filename": file.filename, "error": str(exc)}},
        )
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    meta = {
        "source_path": str(dest_path),
        "filename": file.filename,
        "title": Path(file.filename).stem,
        "platform": "Local",
        "size": written,
        **probed,
        "outputs": {},
        "assets": {},
    }
    write_job_meta(job_id, meta)
    logger.info(
        "Uploaded local media file into workspace",
        extra={"context": {"job_id": job_id, "filename": file.filename, "size_bytes": written}},
    )
    return _format_source_response(job_id, meta)


@router.post("/asset/{job_id}")
async def upload_compositing_asset(
    job_id: str,
    role: Literal["bg", "watermark"] = Form(...),
    file: UploadFile = File(...),
) -> dict:
    """Uploads a chroma replacement background (image/video) or watermark PNG/image for a job."""
    try:
        job_dir = resolve_job_dir(job_id)
        meta = read_job_meta(job_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    if not file.filename:
        raise HTTPException(status_code=400, detail="Asset file has no filename.")

    max_bytes = settings.MEDIA_MAX_UPLOAD_MB * 1024 * 1024
    asset_id = uuid.uuid4().hex[:12]
    suffix = Path(file.filename).suffix.lower() or ".png"
    dest_path = job_dir / f"asset_{role}_{asset_id}{suffix}"

    written = 0
    with dest_path.open("wb") as out_f:
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            written += len(chunk)
            if written > max_bytes:
                dest_path.unlink(missing_ok=True)
                raise HTTPException(
                    status_code=413,
                    detail=f"Asset exceeds {settings.MEDIA_MAX_UPLOAD_MB} MB limit.",
                )
            out_f.write(chunk)

    is_image = suffix in IMAGE_EXTENSIONS or (file.content_type or "").startswith("image/")
    assets = meta.get("assets", {})
    assets[asset_id] = {
        "path": str(dest_path),
        "filename": file.filename,
        "role": role,
        "is_image": is_image,
        "size": written,
    }
    meta["assets"] = assets
    write_job_meta(job_id, meta)

    logger.info(
        "Uploaded compositing asset",
        extra={"context": {"job_id": job_id, "asset_id": asset_id, "role": role, "is_image": is_image}},
    )
    return {
        "assetId": asset_id,
        "filename": file.filename,
        "role": role,
        "isImage": is_image,
        "size": written,
    }


@router.get("/source/{job_id}")
async def stream_source_media(job_id: str, download: int = Query(0)) -> FileResponse:
    try:
        meta = read_job_meta(job_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    src_path = Path(meta["source_path"])
    if not src_path.is_file():
        raise HTTPException(status_code=404, detail="Source media file no longer exists.")

    mime, _ = mimetypes.guess_type(src_path.name)
    headers = {}
    if download == 1:
        headers["Content-Disposition"] = _content_disposition(meta["filename"])

    return FileResponse(
        path=str(src_path),
        media_type=mime or "application/octet-stream",
        headers=headers,
    )


@router.post("/process")
async def process_media_endpoint(req: ProcessMediaRequest) -> dict:
    if req.trim_end <= req.trim_start:
        raise HTTPException(status_code=400, detail="trim_end must be greater than trim_start.")

    try:
        meta = read_job_meta(req.job_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    src_path = Path(meta["source_path"])
    if not src_path.is_file():
        raise HTTPException(status_code=404, detail="Source media file expired.")

    assets = meta.get("assets", {})
    bg_path: Optional[Path] = None
    bg_is_image = True
    if req.chroma_enabled and req.chroma_bg_mode == "media":
        bg_entry = assets.get(req.chroma_bg_asset_id or "")
        if not bg_entry:
            raise HTTPException(status_code=400, detail="Replacement background asset not found.")
        bg_path = Path(bg_entry["path"])
        bg_is_image = bool(bg_entry["is_image"])

    wm_path: Optional[Path] = None
    if req.watermark_enabled:
        wm_entry = assets.get(req.watermark_asset_id or "")
        if not wm_entry:
            raise HTTPException(status_code=400, detail="Watermark asset not found.")
        wm_path = Path(wm_entry["path"])

    params = TranscodeParams(
        trim_start=req.trim_start,
        trim_end=req.trim_end,
        crop_enabled=req.crop_enabled,
        crop_x=req.crop_x,
        crop_y=req.crop_y,
        crop_w=req.crop_w,
        crop_h=req.crop_h,
        chroma_enabled=req.chroma_enabled,
        chroma_key_color=req.chroma_key_color,
        chroma_similarity=req.chroma_similarity,
        chroma_blend=req.chroma_blend,
        chroma_despill=req.chroma_despill,
        chroma_bg_mode=req.chroma_bg_mode,
        chroma_bg_color=req.chroma_bg_color,
        chroma_bg_blur=req.chroma_bg_blur,
        chroma_bg_path=bg_path,
        chroma_bg_is_image=bg_is_image,
        watermark_enabled=req.watermark_enabled,
        watermark_path=wm_path,
        watermark_x_norm=req.watermark_x_norm,
        watermark_y_norm=req.watermark_y_norm,
        watermark_scale=req.watermark_scale,
        watermark_opacity=req.watermark_opacity,
        output_format=req.output_format,
        resolution=req.resolution,
        crf=req.crf,
        preset=req.preset,
        speed=req.speed,
        gif_fps=req.gif_fps,
        gif_width=req.gif_width,
        mute=req.mute,
        volume=req.volume,
        fade_in=req.fade_in,
        fade_out=req.fade_out,
        mp3_bitrate=req.mp3_bitrate,
    )

    try:
        result = await asyncio.to_thread(
            process_media,
            src_path,
            meta,
            src_path.parent,
            params,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    outputs = meta.get("outputs", {})
    out_key = result["output_key"]
    outputs[out_key] = {
        "path": result["output_path"],
        "filename": result["filename"],
        "mime": result["mime"],
        "size": result["size"],
    }
    meta["outputs"] = outputs
    write_job_meta(req.job_id, meta)

    return {
        "jobId": req.job_id,
        "outputKey": out_key,
        "filename": result["filename"],
        "size": result["size"],
        "mime": result["mime"],
        "command": result["command"],
        "logs": result["logs_tail"],
        "previewUrl": f"/api/media/output/{req.job_id}/{out_key}",
        "downloadUrl": f"/api/media/output/{req.job_id}/{out_key}?download=1",
    }


@router.get("/output/{job_id}/{output_key}")
async def stream_processed_output(
    job_id: str,
    output_key: str,
    download: int = Query(0),
) -> FileResponse:
    try:
        meta = read_job_meta(job_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    out_entry = meta.get("outputs", {}).get(output_key)
    if not out_entry:
        raise HTTPException(status_code=404, detail="Output artifact not found.")

    out_path = Path(out_entry["path"])
    if not out_path.is_file():
        raise HTTPException(status_code=404, detail="Output file expired.")

    headers = {}
    if download == 1:
        headers["Content-Disposition"] = _content_disposition(out_entry["filename"])

    return FileResponse(
        path=str(out_path),
        media_type=out_entry["mime"],
        headers=headers,
    )
