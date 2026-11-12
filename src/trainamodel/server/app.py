"""TAM Server - FastAPI adapter over the Python core."""

import time
import uuid
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from src.db.config import dispose_engine, get_engine
from src.remote.orchestrator import RemoteTrainingOrchestrator
from src.trainamodel.server.routes import datasets, models, remote, settings, training

structlog.configure(
    processors=[
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.dev.ConsoleRenderer(),
    ],
    wrapper_class=structlog.make_filtering_bound_logger(structlog.get_config()["wrapper_class"].level if hasattr(structlog.get_config().get("wrapper_class"), "level") else 0),
    context_class=dict,
    logger_factory=structlog.PrintLoggerFactory(),
    cache_logger_on_first_use=True,
)

log = structlog.get_logger()

@asynccontextmanager
async def lifespan(_: FastAPI):
    # Services build their session factories at import; this makes sure the
    # default database exists and its migrations are current, resumes any
    # remote jobs left active by a previous run, and disposes engine
    # connections cleanly on shutdown.
    get_engine()
    try:
        from src.remote.providers.huggingface import register_huggingface_provider

        register_huggingface_provider()
    except ImportError:
        log.warning("provider_unavailable", provider="huggingface", reason="huggingface_hub not installed")
    RemoteTrainingOrchestrator().recover_jobs()
    yield
    dispose_engine()


app = FastAPI(
    title="TAM API",
    description="Train a Model - API Server",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_request_id(request: Request, call_next):
    request_id = str(uuid.uuid4())[:8]
    structlog.contextvars.clear_contextvars()
    structlog.contextvars.bind_contextvars(request_id=request_id)

    start = time.perf_counter()
    log.info("request_started", method=request.method, path=request.url.path)

    response = await call_next(request)

    duration_ms = round((time.perf_counter() - start) * 1000, 1)
    log.info("request_completed", status_code=response.status_code, duration_ms=duration_ms)

    response.headers["X-Request-ID"] = request_id
    return response


app.include_router(datasets.router, prefix="/datasets", tags=["datasets"])
app.include_router(settings.router, prefix="/settings", tags=["settings"])
app.include_router(training.router, prefix="/training", tags=["training"])
app.include_router(models.router, prefix="/models", tags=["models"])
app.include_router(remote.router, prefix="/remote", tags=["remote"])


@app.get("/")
def root():
    return {"name": "TAM API", "version": "0.1.0"}


@app.get("/health")
def health():
    return {"status": "ok"}
