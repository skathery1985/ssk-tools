"""Structured rotating file logger for SSK Labs."""

import json
import logging
from datetime import datetime, timezone
from logging.handlers import RotatingFileHandler

from server.config import settings


class JsonLineFormatter(logging.Formatter):
    """Formats log records as structured JSON lines for production diagnostics."""

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        context = getattr(record, "context", None)
        if context is not None:
            payload["context"] = context
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False)


def configure_logging() -> logging.Logger:
    """Initializes the application root logger with rotating file persistence."""
    log_dir = settings.log_dir_path
    log_dir.mkdir(parents=True, exist_ok=True)
    log_file = log_dir / settings.LOG_FILENAME

    logger = logging.getLogger("ssk_labs")
    if logger.handlers:
        return logger

    level = getattr(logging, settings.LOG_LEVEL.upper(), None)
    if not isinstance(level, int):
        raise ValueError(f"Invalid LOG_LEVEL configured: {settings.LOG_LEVEL}")

    logger.setLevel(level)
    logger.propagate = False

    file_handler = RotatingFileHandler(
        filename=str(log_file),
        maxBytes=settings.LOG_MAX_BYTES,
        backupCount=settings.LOG_BACKUP_COUNT,
        encoding="utf-8",
    )
    file_handler.setFormatter(JsonLineFormatter())
    logger.addHandler(file_handler)

    stream_handler = logging.StreamHandler()
    stream_handler.setFormatter(
        logging.Formatter("%(asctime)s [%(levelname)s] %(name)s: %(message)s")
    )
    logger.addHandler(stream_handler)

    return logger


logger = configure_logging()
