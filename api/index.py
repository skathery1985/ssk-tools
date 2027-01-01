"""Vercel Python ASGI Serverless entrypoint for SSK Labs (Frontend + /api/health, /api/oidc/* & stateless /api/media/fetch-social)."""

import asyncio
import sys
import time
from pathlib import Path
from typing import Literal

_ROOT = Path(__file__).resolve().parent.parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, HttpUrl

from server.config import settings
from server.logger import logger
from server.routers.network import router as network_router
from server.routers.oidc import router as oidc_router, virtual_idp_router
from server.services.ytdlp_service import open_stateless_social_stream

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
    expose_headers=[
        "Content-Disposition",
        "Content-Length",
        "X-Media-Title",
        "X-Media-Platform",
        "X-Media-Filename",
        "X-Media-Muxed",
        "X-Media-Needs-Audio",
    ],
)


@app.middleware("http")
async def log_and_cache_control(request: Request, call_next):
    path = request.url.path
    if path.startswith("/virtual-idp/"):
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response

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


app.include_router(network_router)
app.include_router(oidc_router)
app.include_router(virtual_idp_router)


class FetchSocialRequest(BaseModel):
    url: HttpUrl
    mode: Literal["auto", "audio", "mute"]
    quality: Literal["max", "2160", "1440", "1080", "720", "480", "360"]
    stream_part: Literal["full", "video", "audio"] = "full"


@app.post("/api/media/fetch-social")
async def vercel_fetch_social(req: FetchSocialRequest) -> StreamingResponse:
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


# Mount Scoped Static Frontend Directories (never exposes server/ or .env)
app.mount("/config", StaticFiles(directory=str(_ROOT / "config")), name="config")
app.mount("/assets", StaticFiles(directory=str(_ROOT / "assets")), name="assets")
app.mount("/shared", StaticFiles(directory=str(_ROOT / "shared")), name="shared")
app.mount("/apps", StaticFiles(directory=str(_ROOT / "apps"), html=True), name="apps")


@app.get("/", include_in_schema=False)
@app.get("/index.html", include_in_schema=False)
async def serve_launchpad() -> FileResponse:
    return FileResponse(str(_ROOT / "index.html"))
