"""Vercel Python ASGI Serverless entrypoint for SSK Labs (Frontend + /api/health & /api/oidc/*)."""

import sys
import time
from pathlib import Path

_ROOT = Path(__file__).resolve().parent.parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from server.config import settings
from server.logger import logger
from server.routers.oidc import router as oidc_router

app = FastAPI(
    title="SSK Labs",
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def log_and_cache_control(request: Request, call_next):
    path = request.url.path
    if not path.startswith("/api/"):
        response = await call_next(request)
        if path.startswith("/assets/fonts/"):
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        elif path == "/" or path.endswith((".html", ".css", ".js", ".json", ".svg")) or "." not in path.rsplit("/", 1)[-1]:
            response.headers["Cache-Control"] = "public, max-age=0, s-maxage=31536000, stale-while-revalidate=86400"
        return response

    t0 = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
    logger.info(
        "Vercel serverless API request processed",
        extra={
            "context": {
                "method": request.method,
                "path": path,
                "status_code": response.status_code,
                "elapsed_ms": elapsed_ms,
            }
        },
    )
    return response


@app.get("/api/health")
async def health_check() -> dict:
    return {"status": "ok", "runtime": "vercel-serverless"}


app.include_router(oidc_router)


@app.api_route("/api/media/{media_path:path}", methods=["GET", "POST"])
async def media_requires_railway_backend(media_path: str):
    logger.warning(
        "Media Studio endpoint called on Vercel serverless without Railway apiBaseUrl",
        extra={"context": {"media_path": media_path}},
    )
    raise HTTPException(
        status_code=503,
        detail=(
            "Media Studio requires the native FFmpeg + yt-dlp Railway container backend. "
            "Deploy this repo to Railway and set \"apiBaseUrl\" in config/platform.json to your Railway URL."
        ),
    )


# Mount Scoped Static Frontend Directories (never exposes server/ or .env)
app.mount("/config", StaticFiles(directory=str(_ROOT / "config")), name="config")
app.mount("/assets", StaticFiles(directory=str(_ROOT / "assets")), name="assets")
app.mount("/shared", StaticFiles(directory=str(_ROOT / "shared")), name="shared")
app.mount("/apps", StaticFiles(directory=str(_ROOT / "apps"), html=True), name="apps")


@app.get("/", include_in_schema=False)
@app.get("/index.html", include_in_schema=False)
async def serve_launchpad() -> FileResponse:
    return FileResponse(str(_ROOT / "index.html"))
