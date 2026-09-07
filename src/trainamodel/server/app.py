"""TAM Server - FastAPI adapter over the Python core."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.trainamodel.server.routes import datasets, training, models

app = FastAPI(
    title="TAM API",
    description="Train a Model - API Server",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(datasets.router, prefix="/datasets", tags=["datasets"])
app.include_router(training.router, prefix="/training", tags=["training"])
app.include_router(models.router, prefix="/models", tags=["models"])


@app.get("/")
def root():
    return {"name": "TAM API", "version": "0.1.0"}


@app.get("/health")
def health():
    return {"status": "ok"}
