<p align="center">
  <img src="assets/tam-logo.svg" alt="tam - Train a Model" width="220" />
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-141412" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/python-3.11%2B-141412" alt="Python 3.11+" />
  <img src="https://img.shields.io/badge/node-18%2B-141412" alt="Node 18+" />
</p>

# tam: Train a Model

Train a local model from a dataset and generate a client to use it. Everything runs on
your machine: no account, no upload, no hosted training.

## Surfaces

| Surface | Where | What it is |
| --- | --- | --- |
| **Library** | `src/` | Python package for dataset loading, task inference, training, inference, and client generation. Import it from your own code. |
| **CLI** | `cli/`, command `tam` | Terminal entry point for `train`, `predict`, `client`, `datasets`, `models`, `server`, and `studio`. |
| **Studio** | `studio/` | Next.js workspace UI over the local API: datasets, training runs, models, settings, and the assistant. |
| **API** | `src/trainamodel/server/` | FastAPI boundary that Studio and generated clients talk to. |

## What it does

1. **Load data**: CSV, TSV, JSON, JSONL, Parquet, XLSX, or labelled image folders.
2. **Train locally**: tabular classification or regression, and image classification.
3. **Generate a client**: a Python loader or TypeScript HTTP client.
4. **Use Studio**: inspect the same local API, datasets, and saved models.

## Architecture

```
Studio (Next.js) ──┐
CLI (tam) ─────────┼──▶ API server (FastAPI) ──▶ Python core (library)
Generated clients ─┘
```

## Repository layout

```
trainamodel/
  src/                     # Python library
    trainamodel/server/    # FastAPI app and routes
    dataset/               # loaders, validation, Hugging Face adapter
    trainer/               # local models and training loop
    services/              # dataset, training, and model services
    client/                # Python and TypeScript client generation
    common/                # paths, config, shared types
  cli/                     # `tam` command line entry point
  studio/                  # Next.js Studio workspace
  docs/                    # documentation site
  assets/                  # tam logo and mark
  tests/                   # behavior tests mirroring src/
  architecture/            # C4 model and system boundaries
```

## Getting started

### Prerequisites

- Python 3.11+
- Node.js 18+

### Installation

```bash
python3 -m venv .venv
.venv/bin/pip install -e '.[dev]'
cd studio && npm install
```

Kaggle and Hugging Face imports are optional extras:

```bash
.venv/bin/pip install -e '.[integrations]'
```

### Run it locally

Start the API and Studio together:

```bash
.venv/bin/tam studio
```

That serves the API on `http://127.0.0.1:8000` and Studio on
`http://localhost:3000`. To run them in separate terminals:

```bash
# terminal 1: API
.venv/bin/tam server

# terminal 2: Studio
cd studio && npm run dev
```

Studio reads the API at `http://localhost:8000`. If the sidebar says "API offline",
the server is not running. Datasets, models, and training plots are stored under
`~/.tam/`. Set `TAM_API_URL` to point Studio at a different API origin.

Before opening a pull request, run the checks from [Standards](#standards):

```bash
.venv/bin/python -m pytest -q tests
cd studio && npx tsc --noEmit && npm run lint
```

### CLI usage

```bash
# train a model
tam train --data ./data.csv --task auto --device auto

# choose an optimizer (adam, adamw, sgd, rmsprop, adagrad, adamax)
tam train --data ./data.csv --optimizer sgd --lr 0.01
tam train --data ./data.csv --optimizer adamw '--optimizer-kwargs={"weight_decay": 0.01}'

# control the train/val/test split
tam train --data ./data.csv --val-split 0.1 --test-split 0.2

# generate a client
tam client --model ./my-model --lang python

# start the API and Studio together
tam studio

# start the API server only
tam server

# manage datasets and models
tam datasets list
tam models list
```

If you run Studio on its own with `npm run dev`, start the API separately with
`tam server`; Studio reads it at `http://localhost:8000`.

### Studio (standalone)

```bash
cd studio
npm run dev
```

## API server

The API server is the boundary between Studio and the Python core:

```bash
tam server
```

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Health check used by Studio |
| `GET` | `/datasets` | List datasets |
| `GET` | `/datasets/:id` | Dataset metadata |
| `DELETE` | `/datasets/:id` | Delete a dataset |
| `POST` | `/datasets/upload` | Upload a file |
| `POST` | `/datasets/url` | Import from a public URL |
| `POST` | `/datasets/kaggle` | Import from Kaggle |
| `POST` | `/datasets/huggingface` | Import one file from a public Hub dataset |
| `POST` | `/training` | Start a training run |
| `GET` | `/models` | List saved models |
| `GET` | `/models/:id` | Model metadata |
| `POST` | `/models/:id/predict` | Run inference |
| `GET` | `/models/:id/plot` | Training plot |

## Supported today

- Local CPU, CUDA, and MPS device selection.
- Tabular classification and regression with numeric features.
- Labelled image classification.
- Local FastAPI API, Studio, generated Python client, and TypeScript HTTP client.

## Input formats

| Type | Formats |
| --- | --- |
| Tabular | CSV, JSON, JSONL, Parquet, XLSX, TSV |
| Images | Labelled PNG, JPG, JPEG, WebP, BMP, GIF folders or manifests |
| Archives | ZIP, TAR, GZ, BZ2, TGZ (extracted on import) |

Audio loading and remote GPU execution are not training workflows today. See the
documentation status page before relying on a feature.

## Standards

These apply to every change in this repository.

- **Python**: 3.11+, Ruff with `E`, `F`, `I`, `N`, and `W`, 120-character lines. Public
  functions carry type hints.
- **TypeScript**: strict mode, ESLint (see `studio/eslint.config.mjs`), and Tailwind tokens
  defined in `studio/src/app/globals.css`. Do not hard-code colors.
- **Design**: follow [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). Ink, paper, and one accent;
  Geist and Geist Mono; 6-8px control radii; visible focus rings; light/dark parity; no
  gradients or decorative dashboard chrome.
- **Brand**: use the tam mark unchanged. It is the training-curve stroke with its orange
  endpoint ([`assets/tam-mark.svg`](assets/tam-mark.svg),
  [`assets/tam-logo.svg`](assets/tam-logo.svg)).
- **Commits**: Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`). Keep
  `tam` lowercase in user-facing copy.
- **Checks**: `pytest -q tests`, `cd studio && npx tsc --noEmit`, and `npm run lint`.
- **Docs**: describe only what the code and tests cover. Mark planned work as planned.

## Documentation and contributing

- Read the documentation app in [`docs/`](docs/README.md).
- See [CONTRIBUTING.md](CONTRIBUTING.md) for local development and pull requests.
- See [SECURITY.md](SECURITY.md) for reporting vulnerabilities.

## License

MIT
