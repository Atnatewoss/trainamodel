# tam: Train a Model

Train a local model from a dataset and generate a client to use it.

## What it does

1. **Load data** - CSV, TSV, JSON, JSONL, Parquet, XLSX, or labelled image folders.
2. **Train locally** - tabular classification or regression, and image classification.
3. **Generate a client** - produce a Python loader or TypeScript HTTP client.
4. **Use Studio** - inspect the same local API, datasets, and saved models.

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

## Repository structure

```
trainamodel/
  src/
    trainamodel/    # Python package
      server/       # FastAPI API server
      server/       # FastAPI adapter
    dataset/        # loaders and validation
    trainer/        # local models and training
    services/       # model and dataset application services
    client/         # Python and TypeScript client generation
  studio/           # Next.js local workspace UI
  docs/             # farming-labs documentation site
  cli/              # tam CLI entry point
  tests/            # focused behavior tests
  architecture/     # C4 model and system boundaries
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
# train a local model
tam train --data ./my_dataset --task auto --device auto

# choose an optimizer (adam, adamw, sgd, rmsprop, adagrad, adamax)
tam train --data ./data.csv --optimizer sgd --lr 0.01
tam train --data ./data.csv --optimizer adamw '--optimizer-kwargs={"weight_decay": 0.01}'

# control the train/val/test split
tam train --data ./data.csv --val-split 0.1 --test-split 0.2

# generate a client
tam client --model ./my-model --lang python

# launch Studio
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

## Supported today

- Local CPU, CUDA, and MPS device selection.
- Tabular classification and regression with numeric features.
- Labelled image classification.
- Local FastAPI API, Studio, generated Python client, and TypeScript HTTP client.

## Input formats

| Type | Formats |
|------|---------|
| Tabular | CSV, JSON, JSONL, Parquet, XLSX, TSV |
| Images | Labelled PNG, JPG, JPEG, WebP, BMP, GIF folders or manifests |

Audio loading and remote GPU execution are not training workflows today. See the documentation status page before relying on a feature.

## Documentation and contributing

- Read the documentation app in [`docs/`](docs/README.md).
- See [CONTRIBUTING.md](CONTRIBUTING.md) for local development and pull requests.
- See [SECURITY.md](SECURITY.md) for reporting vulnerabilities.


## License

MIT
