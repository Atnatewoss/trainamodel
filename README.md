# TAM: Train a Model

A tool that lets anyone provide a dataset, train a model, and get a client to use it.

## What it does

1. **Load dataset** -- accept any format: CSV, JSON, images, audio, URLs, ZIPs
2. **Train model** -- auto-detect task type (classification, regression, image, audio, text) and train via a PyTorch wrapper
3. **Get client** -- generate Python and TypeScript client libraries from the trained model
4. **Studio** -- a Next.js dashboard to view training, manage datasets, and test inference

## Architecture

```
Studio (Next.js) → API Server (FastAPI) → Python Core
```

The CLI (`tam`) orchestrates everything:

```bash
tam train       # Train from CLI
tam studio      # Start API + Next.js Studio
tam server      # Start API server only
```

## Project structure

```
trainamodel/
  src/
    trainamodel/    # Python package
      server/       # FastAPI API server
      dataset/      # loaders, validators, transforms
      trainer/      # models, optimizers, device handling
      client/       # jinja templates, code generation
      common/       # config, types, storage
      utils/        # general utilities
  studio/           # Next.js dashboard
  cli/              # tam CLI entry point
  scripts/          # Legacy scripts (being phased out)
  tests/            # mirrors src structure
```

## Getting started

### Prerequisites

- Python 3.11+
- Node.js 18+

### Installation

```bash
pip install -e .
cd studio && npm install
```

### CLI usage

```bash
# train a model
tam train --data ./my_dataset --task auto --device auto

# choose an optimizer (adam, adamw, sgd, rmsprop, adagrad, adamax)
tam train --data ./data.csv --optimizer sgd --lr 0.01
tam train --data ./data.csv --optimizer adamw '--optimizer-kwargs={"weight_decay": 0.01}'

# control the train/val/test split
tam train --data ./data.csv --val-split 0.1 --test-split 0.2

# generate a client
tam client --model ./my-model --lang python

# launch the studio dashboard (starts API + Next.js)
tam studio

# start API server only
tam server

# manage datasets and models
tam datasets list
tam models list
```

### Studio (standalone)

```bash
cd studio
npm run dev
```

## API Server

The API server provides a clean boundary between Studio and Python core:

```bash
# Start the API server
tam server

# Endpoints
GET  /datasets           # List datasets
GET  /datasets/:id       # Get dataset info
DELETE /datasets/:id     # Delete dataset
GET  /models             # List models
GET  /models/:id         # Get model info
POST /models/:id/predict # Run inference
DELETE /models/:id       # Delete model
GET  /health             # Health check
```

## GPU support

- **Local**: auto-detects CUDA, MPS, or falls back to CPU
- **Remote**: train on a remote GPU via SSH or cloud providers

```bash
tam train --remote ssh://user@host
tam train --remote runpod://endpoint-id
```

## Supported formats

| Type | Formats |
|------|---------|
| Tabular | CSV, JSON, JSONL, Parquet, XLSX, TSV |
| Images | PNG, JPG, WebP (directory or manifest) |
| Audio | WAV, MP3, FLAC, OGG |
| Archives | ZIP, TAR.GZ |
| URLs | Public links, Google Drive, Hugging Face, Kaggle |

## Task detection

TAM auto-detects the task type from your data:

- **Tabular** -> classification or regression
- **Images** -> classification or object detection
- **Audio** -> classification or speech-to-text
- **Text** -> classification or generation

Override with `--task classification` if needed.

## License

MIT
