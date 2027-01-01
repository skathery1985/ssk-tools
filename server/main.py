"""Unified FastAPI server hosting SSK Labs frontend and backend-powered app APIs."""

import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from server.config import settings
from server.logger import logger
from server.routers.media import router as media_router
from server.routers.network import router as network_router
from server.routers.oidc import router as oidc_router, virtual_idp_router
from server.services.storage_service import cleanup_expired_jobs, ensure_workspace_root


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_workspace_root()
    cleanup_expired_jobs()
    logger.info(
        "SSK Labs server started",
        extra={"context": {"host": settings.APP_HOST, "port": settings.APP_PORT}},
    )
    yield
    logger.info("SSK Labs server shutting down")


app = FastAPI(
    title="SSK Labs",
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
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
        "Content-Range",
        "Accept-Ranges",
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
        if path == "/" or path.endswith((".html", ".css", ".js", ".json")) or "." not in path.rsplit("/", 1)[-1]:
            response.headers["Cache-Control"] = "no-cache, must-revalidate"
        return response

    t0 = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
    logger.info(
        "API request processed",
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
    return {"status": "ok"}


# Mount Backend API Routers
app.include_router(media_router)
app.include_router(network_router)
app.include_router(oidc_router)
app.include_router(virtual_idp_router)

# Mount Scoped Static Frontend Directories (never exposes .env, logs/, or server/)
root = settings.root_dir
app.mount("/config", StaticFiles(directory=str(root / "config")), name="config")
app.mount("/assets", StaticFiles(directory=str(root / "assets")), name="assets")
app.mount("/shared", StaticFiles(directory=str(root / "shared")), name="shared")
app.mount("/apps", StaticFiles(directory=str(root / "apps"), html=True), name="apps")


@app.get("/", include_in_schema=False)
@app.get("/index.html", include_in_schema=False)
async def serve_launchpad() -> FileResponse:
    return FileResponse(str(root / "index.html"))


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "server.main:app",
        host=settings.APP_HOST,
        port=settings.APP_PORT,
        reload=False,
    )
