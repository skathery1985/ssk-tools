"""Strict environment configuration loader for SSK Labs (zero hardcoded fallbacks)."""

from pathlib import Path
from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Validated application configuration loaded strictly from environment / .env."""

    APP_HOST: str
    APP_PORT: int = Field(..., validation_alias=AliasChoices("PORT", "APP_PORT"))
    CORS_ALLOWED_ORIGINS: str

    LOG_DIR: str
    LOG_FILENAME: str
    LOG_LEVEL: str
    LOG_MAX_BYTES: int
    LOG_BACKUP_COUNT: int

    MEDIA_TEMP_DIR: str
    MEDIA_JOB_TTL_SECONDS: int
    MEDIA_MAX_UPLOAD_MB: int

    FFMPEG_BINARY: str
    FFPROBE_BINARY: str
    YTDLP_SOCKET_TIMEOUT: int
    OUTPUT_FILE_PREFIX: str
    OIDC_HTTP_TIMEOUT: int
    OIDC_PLAYGROUND_SIGNING_SECRET: str
    OIDC_PLAYGROUND_CODE_TTL_SECONDS: int
    OIDC_PLAYGROUND_TOKEN_TTL_SECONDS: int

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    @property
    def root_dir(self) -> Path:
        return ROOT_DIR

    @property
    def log_dir_path(self) -> Path:
        path = Path(self.LOG_DIR)
        return path if path.is_absolute() else (ROOT_DIR / path)

    @property
    def media_temp_path(self) -> Path:
        path = Path(self.MEDIA_TEMP_DIR)
        return path if path.is_absolute() else (ROOT_DIR / path)

    @property
    def cors_origins_list(self) -> list[str]:
        origins = [item.strip() for item in self.CORS_ALLOWED_ORIGINS.split(",") if item.strip()]
        return origins


settings = Settings()
