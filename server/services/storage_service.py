"""Scoped workspace storage & TTL cleanup service for Media Studio jobs."""

import json
import re
import shutil
import time
import uuid
from pathlib import Path
from typing import Any, Dict

from server.config import settings
from server.logger import logger

VALID_ID_RE = re.compile(r"^[a-f0-9]{32}$")


def ensure_workspace_root() -> Path:
    root = settings.media_temp_path
    root.mkdir(parents=True, exist_ok=True)
    return root


def create_job_dir() -> tuple[str, Path]:
    cleanup_expired_jobs()
    job_id = uuid.uuid4().hex
    job_dir = ensure_workspace_root() / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    return job_id, job_dir


def resolve_job_dir(job_id: str) -> Path:
    if not VALID_ID_RE.match(job_id):
        raise FileNotFoundError("Invalid job identifier format.")
    job_dir = ensure_workspace_root() / job_id
    if not job_dir.is_dir():
        raise FileNotFoundError(f"Media session '{job_id}' not found or expired.")
    return job_dir


def write_job_meta(job_id: str, metadata: Dict[str, Any]) -> None:
    job_dir = resolve_job_dir(job_id)
    payload = {**metadata, "updated_at": time.time()}
    (job_dir / "meta.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def read_job_meta(job_id: str) -> Dict[str, Any]:
    job_dir = resolve_job_dir(job_id)
    meta_file = job_dir / "meta.json"
    if not meta_file.is_file():
        raise FileNotFoundError(f"Metadata missing for session '{job_id}'.")
    return json.loads(meta_file.read_text(encoding="utf-8"))


def cleanup_expired_jobs() -> int:
    root = ensure_workspace_root()
    now = time.time()
    ttl = settings.MEDIA_JOB_TTL_SECONDS
    removed = 0

    for entry in root.iterdir():
        if not entry.is_dir():
            continue
        try:
            age = now - entry.stat().st_mtime
            if age > ttl:
                shutil.rmtree(entry, ignore_errors=True)
                removed += 1
        except OSError as exc:
            logger.warning(
                "Failed to inspect or remove expired media workspace folder",
                extra={"context": {"folder": str(entry), "error": str(exc)}},
            )

    if removed > 0:
        logger.info(
            "Purged expired media workspace directories",
            extra={"context": {"removed_count": removed, "ttl_seconds": ttl}},
        )
    return removed
