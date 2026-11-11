# Catching up with TAM

Snapshot: 2026-11-06, branch `main`, commit `9c60d8a` (merge of PR #17), working tree clean.
Last commit: 2026-09-07. The project has been idle for about two months.

## The goal

TAM (Train a Model) is meant to take a dataset and turn it into a usable model without ML
expertise:

1. Load data in any common format or source.
2. Detect the task type.
3. Train a model through a PyTorch wrapper.
4. Generate a client library for inference.
5. Provide Studio, a dashboard over the whole flow.

The current README and `ideas.md` describe the full vision. This document describes what is
actually built.

## Where the timeline is

The repo is at the end of its "make the architecture real" phase, not the end of the product.

| Phase | Dates | What landed |
| --- | --- | --- |
| Prototype | Sep 4 | Project skeleton, dataset loaders, Studio sample datasets, first trainer |
| Training depth | Sep 5 | Optimizer registry, configurable splits, training plots, Kaggle and Hugging Face imports, UI overhaul |
| Architecture | Sep 7 | Client library, file upload, CLI plus FastAPI server, structured logging, Studio moved off Next.js API routes, service layer, `tam predict` |

The architecture is now the intended one:

```
Studio (Next.js) -> API server (FastAPI) -> services -> Python core
CLI (tam) ------------------------------> services -> Python core
```

PR #15 extracted `src/services/` as the single entry point. PR #17 added `tam predict`.
The last merge was 17 PRs in, with no tags and no release.

The next phase should be "make the existing flow work end to end", then "add model types".
Right now the layers exist but their contracts do not fully agree.

## What actually works

Python core:

- Tabular loading: CSV, TSV, JSON, JSONL, Parquet, XLSX, plus directory detection.
- URL download, ZIP/TAR extraction, image and audio dataset scanning.
- Dataset validation and task inference for tabular data.
- Tabular classification and regression training with Adam, AdamW, SGD, RMSprop, Adagrad,
  and Adamax, configurable splits, metrics, plots, and metadata.
- `TAMModel.load()` and `predict()` for tabular models inside this repo.
- CLI: `train`, `predict`, `client`, `studio`, `server`, `datasets`, `models`.

Server and Studio:

- FastAPI app with dataset, training, and model routes, including upload, URL import, Kaggle
  import, Hugging Face download, prediction, and plot serving.
- Studio pages for overview, datasets, training, models, model detail, and settings.
- Studio reads datasets and models through `studio/src/lib/api.ts`.

Tests:

- 65 test functions across CLI, services, dataset loading, trainer, and optimizers.
- The suite was not run for this snapshot because `torch` is not installed in the current
  environment. There is no CI workflow and no Python lockfile.

## Known gaps and regressions

These are ordered by how much they block the core promise.

### P0: Studio does not complete the train flow

1. Training from Studio sends `source: selected.filename`
   (`studio/src/app/training/page.tsx:147`). `TrainingService.start()` treats a provided
   `source` as authoritative and never resolves the dataset metadata path. A bare filename
   usually does not exist in the server working directory, so training fails. Fix: omit
   `source` and let the service resolve `dataset_id`.
2. Uploaded and URL-imported datasets get ad hoc metadata from
   `src/trainamodel/server/routes/datasets.py:211`, with a slug id. Training then runs
   `Dataset.load()` and writes a second dataset directory with a hash id. The same data can
   appear twice in `~/.tam/datasets`. Fix: use the core `Dataset` loader to create metadata.

### P0: Studio reads fields the API does not return

The server returns `name`, `task_type`, and no `model_path`, `size_mb`, or `has_plot`.
The UI expects `dataset_name`, `task`, `model_path`, `size_mb`, and `has_plot` in
`studio/src/app/models/[id]/page.tsx` and `studio/src/app/models/page.tsx`. Result: blank
titles, empty filters, no plot, and no size. Pick one contract and map it in one place.

### P0: leftover Next.js API URLs

- `studio/src/app/datasets/[id]/page.tsx:34` still calls `fetch("/api/datasets")`, but the
  Next.js API routes were deleted in PR #14. The detail page always shows "not found".
- Plot images use `/api/models/<id>/plot` in the model list, model detail, and training page.
  The API runs on port 8000, so these URLs hit Next.js and 404. `models.getPlotUrl(id)` in
  `studio/src/lib/api.ts` already points at the right server.

### P0: duplicate dataset lists

Overview, Datasets, and Training all set both `samples` and `loaded` from the same
`datasets.list()` response. Lists render twice and counts double. There is no separate
sample-dataset source anymore. Fix: one list, or add a real sample source.

### P1: `tam client` and generated clients are not usable

- `tam client --model <id>` resolves `Path("").parent` to `.` because model metadata has no
  `source_path`, then fails looking for `./metadata.json`
  (`cli/main.py:214-220`). Fix: resolve ids directly from `MODELS_DIR`.
- The Python template contains Jinja `{% if %}` / `{% else %}` blocks, but
  `src/client/generator.py` only does string replacement. Generated code is invalid. Fix:
  render with Jinja2, or split the template.
- The TypeScript client is a placeholder that returns `{ prediction: 0 }`
  (`src/client/templates/typescript/template.ts:59`). Either make it call the HTTP API or
  stop advertising it.
- Generated clients require `torch` and the exact model class inline. This is not a thin
  `pip install tam-client` / `npm install tam-client` package as the README claims.

### P1: inference input handling is unsafe

- `TAMModel._validate_inputs()` is an empty loop (`src/client/base.py:107-116`).
- Feature order in `predict()` follows dict insertion order, while training used DataFrame
  column order. Passing keys in a different order silently produces wrong predictions.
- Model metadata stores `num_features` but not the feature names or order.
- Non-numeric feature columns are silently dropped when preparing tabular data
  (`src/trainer/trainer.py:109`). There is no categorical encoding.

### P1: model identity and versioning

- Model directory id is `md5(source + name)` from the dataset. Retraining the same dataset
  overwrites the previous model. Completed runs are recorded in the `training_runs` table,
  but there is no model registry or versioned artifacts.

### P2: Hugging Face import is a downloader, not a model import

`scripts/hf_pull.py` downloads a snapshot but writes no TAM `metadata.json` and no
`model.pt`. Models pulled this way cannot be listed after refresh or used for prediction.
Studio inserts a fake model into local state, which disappears on reload. Either add an
adapter for supported pipelines or label these as external downloads.

### P2: packaging and docs overclaim

- ~~`pyproject.toml` names the package `trainamodel`, but code imports top-level `src.*` and
  `cli.main`. `pip install .` likely produces a broken install outside the repo. Only
  editable use from the repo root is known to work.~~ Resolved: the wheel ships `src` and
  `cli` as top-level packages and is verified in a clean venv — imports resolve from
  site-packages and the remote workload entrypoint trains from the installed wheel alone
  (`src/remote/workload.py` builds provider-independent bundles around it).
- README claims remote GPU training, image/audio/text training, and installable clients.
  None exist yet. README also documents flags that `tam train` ignores: `--remote`,
  `--val-split`, `--test-split`, `--optimizer-kwargs`. The CLI uses
  `parse_known_args`, so unknown flags fail silently.
- The Settings page holds state that is never persisted or sent anywhere. Partly
  resolved: the Hugging Face token now persists server-side (owner-only file, never the
  database). The OpenAI assistant key stays browser-session-only by design — make that
  explicit in the UI copy if it confuses users.

## Potential next tasks

### Workload packaging — known limits (from review, do not block provider work)

- Dependency reproducibility: bundle `requirements.txt` is constraint-based, not locked. Pin
  or lock the remote environment before production so the same workload cannot silently
  install different dependency versions later.
- Image training: image requirements are statically checked; no clean-environment image
  training run yet. Add one when practical.
- Reference datasets (URL sources) are re-resolved remotely and depend on network access
  and the remote source remaining available. Make this explicit in the API and UI.
- Archive hardening: traversal checks exist; before accepting untrusted bundles in
  production also verify symlink handling, archive size limits and extraction limits.

### Hugging Face provider — implemented, real remote run pending

- `src/remote/providers/huggingface.py` implements the full provider contract against the
  Jobs API of `huggingface_hub` (experimental): bundle upload to a private Hub dataset
  repo, generated uv bootstrap job, stage-to-lifecycle mapping, logs, cancel, and
  artifact retrieval through `result.json`. Covered by mocked-SDK tests incl. an
  orchestrator end-to-end run.
- The HF token lives outside the database: `HF_TOKEN` env var, Studio Settings
  (`/api/settings/hf-token`, stored owner-only at `~/.tam/secrets/hf_token`), or
  `hf auth login` storage — resolution order env → Settings → hf CLI
  (`src/common/secrets.py`, `resolve_hf_token()`). The Settings page shows status and
  toasts when no token is configured; responses never echo the value.
- A real minimal remote job is still unrun: it needs a token with Jobs + repo-write
  permissions and pre-paid credits (billing). Verified smoke script: the E2E flow in
  `tests/remote/test_huggingface_provider.py` mirrors it exactly.
- The job filesystem is wiped at job end, so outputs must be pushed to the workload repo
  by the bootstrap (done) or a bucket volume (`volumes=` param exists if needed later).

### Next PR: restore the end-to-end path

1. Define one dataset and model response shape in `studio/src/lib/api.ts` and map server
   responses there. Fix model list, model detail, and plot URLs in one pass.
2. Replace the dataset detail page's old `fetch("/api/datasets")` with `datasets.get(id)`.
3. Remove the duplicated `samples` / `loaded` state. Show one dataset list.
4. Stop sending `source` from the training page. Add one integration test that uploads or
   imports a CSV, trains through the API, then predicts through the API.
5. Make upload and URL import use `Dataset.load()` so metadata has one id and one task type.

### Following PR: make the client real

6. Fix `tam client --model <id>` resolution.
7. Render the Python template correctly and add a test that the generated file compiles.
8. Store `feature_columns` in model metadata, reorder inputs by that list, and validate
   missing and extra keys. Add a shuffled-input test.
9. Choose the TypeScript story: HTTP client against the API, or remove it for now.

### Then: correctness and operations

10. Add categorical feature encoding, or fail loudly when a feature column is dropped.
11. Add model run ids so retraining does not overwrite the previous model.
12. Fold `TrainingService` list/get/delete into `ModelService`.
13. Isolate tests from `~/.tam` with a `TAM_HOME` fixture, add route tests, and add CI.
14. Align README with reality, or mark unimplemented features as planned.

### Later roadmap

Image classification, audio classification, text classification and generation, remote GPU
training, ONNX export, hosted inference, model versioning in Studio, and dataset previews.
These are still ideas, not scoped work.

## How to get running

```bash
pip install -e ".[dev]"
cd studio && npm install

tam train --data ./datasets/houses.csv --target price --epochs 3
tam models list
tam predict --model <model-id> --input '{"sqft": 2000, "bedrooms": 3, "bathrooms": 2, "age_years": 10, "garage": 1}'
tam studio
```

Test command:

```bash
pytest -q
```

Note: the trainer tests write into the real `~/.tam` directory. Set `TAM_HOME` to a temp
directory before running them until the tests are isolated.

## One-line status

The architecture and tabular training core are in place, but the Studio-to-API contract and
the client generation path are broken, so the "dataset to usable client" promise is not yet
delivered end to end.
