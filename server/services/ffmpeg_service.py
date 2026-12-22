"""Native FFmpeg & FFprobe media inspection, chroma key, watermark, and transcoding pipeline."""

import json
import re
import subprocess
import time
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Optional

from server.config import settings
from server.logger import logger

HEX_COLOR_RE = re.compile(r"^#?([0-9a-fA-F]{6})$")


@dataclass
class TranscodeParams:
    trim_start: float
    trim_end: float
    crop_enabled: bool
    crop_x: int
    crop_y: int
    crop_w: int
    crop_h: int
    chroma_enabled: bool
    chroma_key_color: str
    chroma_similarity: float
    chroma_blend: float
    chroma_despill: bool
    chroma_bg_mode: str               # 'color' | 'media'
    chroma_bg_color: str
    chroma_bg_blur: int
    chroma_bg_path: Optional[Path]
    chroma_bg_is_image: bool
    watermark_enabled: bool
    watermark_path: Optional[Path]
    watermark_x_norm: float
    watermark_y_norm: float
    watermark_scale: float
    watermark_opacity: float
    output_format: str                # 'mp4' | 'mp3' | 'gif'
    resolution: str                   # 'original' | '2160' | '1440' | '1080' | '720' | '480' | '360'
    crf: int
    preset: str
    speed: float
    gif_fps: int
    gif_width: int
    mute: bool
    volume: int
    fade_in: float
    fade_out: float
    mp3_bitrate: int


def _to_even(val: int, minimum: int = 2) -> int:
    return max(minimum, (int(val) // 2) * 2)


def _clean_hex(color_str: str) -> str:
    match = HEX_COLOR_RE.match((color_str or "").strip())
    if not match:
        raise ValueError(f"Invalid 6-digit hex color: {color_str}")
    return match.group(1).lower()


def _build_atempo_chain(speed_val: float) -> list[str]:
    stages: list[str] = []
    rem = float(speed_val)
    while rem > 2.0001:
        stages.append("atempo=2.0")
        rem /= 2.0
    while rem < 0.4999:
        stages.append("atempo=0.5")
        rem /= 0.5
    if abs(rem - 1.0) > 0.001:
        stages.append(f"atempo={rem:.4f}")
    return stages


def probe_media(file_path: Path) -> Dict[str, Any]:
    """Inspects media streams and container duration using ffprobe."""
    cmd = [
        settings.FFPROBE_BINARY,
        "-v", "error",
        "-show_entries", "format=duration:stream=codec_type,width,height",
        "-of", "json",
        str(file_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if proc.returncode != 0:
        logger.error(
            "ffprobe failed on media file",
            extra={"context": {"file": str(file_path), "stderr": proc.stderr.strip()}},
        )
        raise RuntimeError("Unable to inspect media streams with ffprobe.")

    data = json.loads(proc.stdout)
    streams = data.get("streams", [])
    fmt = data.get("format", {})

    has_video = False
    has_audio = False
    width = 0
    height = 0

    for stream in streams:
        ctype = stream.get("codec_type")
        if ctype == "video" and not has_video:
            w = int(stream.get("width") or 0)
            h = int(stream.get("height") or 0)
            if w > 0 and h > 0:
                has_video = True
                width = w
                height = h
        elif ctype == "audio":
            has_audio = True

    duration = float(fmt.get("duration") or 0.0)
    if not has_video and not has_audio:
        raise ValueError("File contains no decodable video or audio streams.")

    return {
        "duration": round(duration, 3),
        "width": width,
        "height": height,
        "has_video": has_video,
        "has_audio": has_audio,
    }


def strip_audio_remux(source_path: Path, target_path: Path) -> None:
    """Strips audio stream without re-encoding video when mute extraction is requested."""
    cmd = [
        settings.FFMPEG_BINARY,
        "-y",
        "-i", str(source_path),
        "-c:v", "copy",
        "-an",
        str(target_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg audio strip failed: {proc.stderr[-400:]}")


def process_media(
    source_path: Path,
    source_meta: Dict[str, Any],
    job_dir: Path,
    params: TranscodeParams,
) -> Dict[str, Any]:
    """Executes native FFmpeg trim, crop, chroma key, watermark, speed, audio, and format encoding."""
    t0 = time.perf_counter()

    has_video = bool(source_meta["has_video"])
    has_audio = bool(source_meta["has_audio"])
    src_w = int(source_meta["width"])
    src_h = int(source_meta["height"])

    fmt = params.output_format.lower()
    if fmt not in ("mp4", "mp3", "gif"):
        raise ValueError(f"Unsupported output format: {fmt}")

    if fmt in ("mp4", "gif") and not has_video:
        raise ValueError("Cannot export video/GIF from an audio-only source.")

    if fmt == "mp3" and not has_audio:
        raise ValueError("Source media does not contain an audio stream to export as MP3.")

    clip_duration = max(0.1, params.trim_end - params.trim_start)
    speed = float(params.speed)
    out_duration = max(0.1, clip_duration / speed)

    output_key = uuid.uuid4().hex[:12]
    ext_map = {"mp4": ("mp4", "video/mp4"), "mp3": ("mp3", "audio/mpeg"), "gif": ("gif", "image/gif")}
    ext, mime = ext_map[fmt]
    out_filename = f"{settings.OUTPUT_FILE_PREFIX}-{int(time.time())}.{ext}"
    out_path = job_dir / f"out_{output_key}.{ext}"

    # Input 0: Main media source (trimmed at input level)
    cmd: list[str] = [settings.FFMPEG_BINARY, "-y"]
    if params.trim_start > 0:
        cmd.extend(["-ss", f"{params.trim_start:.3f}"])
    cmd.extend(["-t", f"{clip_duration:.3f}", "-i", str(source_path)])

    # Build audio filter chain
    audio_filters: list[str] = []
    if abs(speed - 1.0) > 0.001:
        audio_filters.extend(_build_atempo_chain(speed))
    if params.volume != 100:
        audio_filters.append(f"volume={params.volume / 100.0:.2f}")
    if params.fade_in > 0:
        d_in = min(params.fade_in, out_duration)
        audio_filters.append(f"afade=t=in:st=0:d={d_in:.2f}")
    if params.fade_out > 0:
        d_out = min(params.fade_out, out_duration)
        st_out = max(0.0, out_duration - d_out)
        audio_filters.append(f"afade=t=out:st={st_out:.2f}:d={d_out:.2f}")

    involved_paths = {str(source_path), str(out_path)}

    if fmt == "mp3":
        cmd.append("-vn")
        if audio_filters:
            cmd.extend(["-af", ",".join(audio_filters)])
        cmd.extend(["-t", f"{out_duration:.3f}", "-c:a", "libmp3lame", "-b:a", f"{params.mp3_bitrate}k", str(out_path)])
    else:
        # Additional inputs for Chroma Key Background & Watermark
        next_input_idx = 1
        bg_input_idx: Optional[int] = None
        wm_input_idx: Optional[int] = None

        if params.chroma_enabled and params.chroma_bg_mode == "media":
            if not params.chroma_bg_path or not params.chroma_bg_path.is_file():
                raise ValueError("Chroma background media asset is missing.")
            if params.chroma_bg_is_image:
                cmd.extend(["-loop", "1", "-i", str(params.chroma_bg_path)])
            else:
                cmd.extend(["-stream_loop", "-1", "-i", str(params.chroma_bg_path)])
            involved_paths.add(str(params.chroma_bg_path))
            bg_input_idx = next_input_idx
            next_input_idx += 1

        if params.watermark_enabled:
            if not params.watermark_path or not params.watermark_path.is_file():
                raise ValueError("Watermark image asset is missing.")
            cmd.extend(["-i", str(params.watermark_path)])
            involved_paths.add(str(params.watermark_path))
            wm_input_idx = next_input_idx
            next_input_idx += 1

        # Determine cropped foreground & final target dimensions
        if params.crop_enabled and src_w > 0 and src_h > 0:
            cw = min(src_w, _to_even(params.crop_w, 16))
            ch = min(src_h, _to_even(params.crop_h, 16))
            cx = max(0, min(src_w - cw, int(params.crop_x)))
            cy = max(0, min(src_h - ch, int(params.crop_y)))
        else:
            cw = _to_even(src_w, 2)
            ch = _to_even(src_h, 2)
            cx = 0
            cy = 0

        if fmt == "gif":
            target_w = _to_even(params.gif_width, 16)
            target_h = _to_even(round(ch * (target_w / max(1, cw))), 16)
        elif params.resolution != "original":
            target_h = _to_even(int(params.resolution), 16)
            target_w = _to_even(round(cw * (target_h / max(1, ch))), 16)
        else:
            target_w, target_h = cw, ch

        # Build multi-stage filter_complex
        chains: list[str] = []
        fg_ops: list[str] = []
        if params.crop_enabled:
            fg_ops.append(f"crop={cw}:{ch}:{cx}:{cy}")
        if speed != 1.0:
            fg_ops.append(f"setpts={1.0 / speed:.6f}*PTS")
        fg_ops.append(f"scale={target_w}:{target_h},setsar=1")

        if params.chroma_enabled:
            key_hex = _clean_hex(params.chroma_key_color)
            sim = max(0.01, min(1.0, float(params.chroma_similarity)))
            blend = max(0.0, min(1.0, float(params.chroma_blend)))
            fg_ops.append(f"format=rgba,colorkey=0x{key_hex}:{sim:.3f}:{blend:.3f}")
            if params.chroma_despill:
                fg_ops.append("despill=type=green")

        chains.append(f"[0:v]{','.join(fg_ops)}[v_fg]")
        cur_v = "[v_fg]"

        # Stage B: Chroma Background Compositing
        if params.chroma_enabled:
            blur_op = f",boxblur={int(params.chroma_bg_blur)}:1" if params.chroma_bg_blur > 0 else ""
            if bg_input_idx is not None:
                chains.append(
                    f"[{bg_input_idx}:v]scale={target_w}:{target_h}:force_original_aspect_ratio=increase,"
                    f"crop={target_w}:{target_h},setsar=1{blur_op}[v_bg]"
                )
            else:
                bg_hex = _clean_hex(params.chroma_bg_color)
                chains.append(f"color=c=0x{bg_hex}:s={target_w}x{target_h}{blur_op}[v_bg]")

            chains.append(f"[v_bg]{cur_v}overlay=0:0:format=auto[v_keyed]")
            cur_v = "[v_keyed]"

        # Stage C: Watermark Overlay
        if params.watermark_enabled and wm_input_idx is not None:
            wm_w = max(16, int(round(target_w * max(0.03, min(0.95, params.watermark_scale)))))
            wm_op = max(0.05, min(1.0, float(params.watermark_opacity)))
            wm_x = max(0.0, min(1.0, float(params.watermark_x_norm)))
            wm_y = max(0.0, min(1.0, float(params.watermark_y_norm)))
            chains.append(f"[{wm_input_idx}:v]format=rgba,colorchannelmixer=aa={wm_op:.3f},scale={wm_w}:-1[v_wm]")
            chains.append(
                f"{cur_v}[v_wm]overlay="
                f"x='min(W-w,max(0,W*{wm_x:.5f}))':"
                f"y='min(H-h,max(0,H*{wm_y:.5f}))':format=auto[v_wmed]"
            )
            cur_v = "[v_wmed]"

        # Stage D: Final Format Output
        if fmt == "gif":
            chains.append(
                f"{cur_v}fps={params.gif_fps},split[s0][s1];"
                f"[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer[v_out]"
            )
            cmd.extend([
                "-filter_complex", ";".join(chains),
                "-map", "[v_out]",
                "-an",
                "-t", f"{out_duration:.3f}",
                "-loop", "0",
                str(out_path),
            ])
        else:
            chains.append(f"{cur_v}format=yuv420p[v_out]")
            cmd.extend([
                "-filter_complex", ";".join(chains),
                "-map", "[v_out]",
            ])

            if params.mute or not has_audio:
                cmd.append("-an")
            else:
                cmd.extend(["-map", "0:a:0"])
                if audio_filters:
                    cmd.extend(["-af", ",".join(audio_filters)])
                cmd.extend(["-c:a", "aac", "-b:a", "192k"])

            cmd.extend([
                "-c:v", "libx264",
                "-preset", params.preset,
                "-crf", str(params.crf),
                "-movflags", "+faststart",
                "-t", f"{out_duration:.3f}",
                str(out_path),
            ])

    display_cmd = " ".join(
        [Path(cmd[0]).name] + [Path(arg).name if arg in involved_paths else arg for arg in cmd[1:]]
    )

    logger.info(
        "Starting native FFmpeg transcode job",
        extra={
            "context": {
                "command": display_cmd,
                "format": fmt,
                "chroma": params.chroma_enabled,
                "watermark": params.watermark_enabled,
            }
        },
    )

    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)

    if proc.returncode != 0 or not out_path.is_file():
        tail = "\n".join(proc.stderr.strip().splitlines()[-15:])
        logger.error(
            "FFmpeg transcode failed",
            extra={"context": {"command": display_cmd, "elapsed_ms": elapsed_ms, "stderr_tail": tail}},
        )
        raise RuntimeError(f"FFmpeg encoding failed: {tail}")

    out_size = out_path.stat().st_size
    logger.info(
        "FFmpeg transcode completed",
        extra={"context": {"output": out_filename, "size_bytes": out_size, "elapsed_ms": elapsed_ms}},
    )

    return {
        "output_key": output_key,
        "output_path": str(out_path),
        "filename": out_filename,
        "size": out_size,
        "mime": mime,
        "command": display_cmd,
        "logs_tail": "\n".join(proc.stderr.strip().splitlines()[-25:]),
    }
