# TAM: Train a Model

A tool that lets anyone provide a dataset, train a model, and get a client to use it.

## What it does

1. **Load dataset** -- accept any format: CSV, JSON, images, audio, URLs, ZIPs
2. **Train model** -- auto-detect task type (classification, regression, image, audio, text) and train via a PyTorch wrapper
3. **Get client** -- generate Python and TypeScript client libraries from the trained model
4. **Studio** -- a Next.js dashboard to view training, manage datasets, and test inference

## Project structure

```
trainamodel/
  src/
    dataset/       # loaders, validators, transforms
    trainer/       # models, optimizers, device handling
    client/        # jinja templates, code generation
    common/        # config, types, storage
    utils/         # general utilities
  studio/          # Next.js dashboard
  cli/             # tam CLI entry point
  tests/           # mirrors src structure
```

## Getting started

### Prerequisites

- Python 3.10+
- Node.js 18+

### Installation

```bash
pip install -e .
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
tam client --model ./my-model --lang python,typescript

# launch the studio dashboard
tam studio
```

### Studio

```bash
cd studio
npm install
npm run dev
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
