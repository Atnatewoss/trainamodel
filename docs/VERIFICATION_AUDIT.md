# Verification audit - 2026-11-06

This is the evidence log for the documentation rewrite. Do not promote an item into a guide until its check is green.

## Fixed in the v0.1 working tree

| Exact failure | Cause | Repair | Follow-up |
| --- | --- | --- | --- |
| `ModuleNotFoundError: No module named 'cli'` | The wheel omitted the CLI package. | Hatch wheel packaging now includes `cli`. | Add a clean-install CI test. |
| `Form data requires "python-multipart" to be installed.` | FastAPI upload route used an undeclared dependency. | Added `python-multipart` to project dependencies. | Exercise upload in route tests. |
| `FileNotFoundError: Metadata not found: metadata.json` from `tam client --model <id>` | The CLI treated the model ID as a source path. | Resolve IDs directly under `MODELS_DIR`. | Add client generation tests. |
| TypeScript client returned `{ prediction: 0 }` | It was a placeholder. | Generation now emits a typed HTTP client. | Compile it in CI. |

## Still open

| Exact failure or limitation | Status | Planned version |
| --- | --- | --- |
| `Training not yet supported for: image` | Image loading exists; training does not. | v0.5 |
| `Training not yet supported for: audio` | Audio loading exists; training does not. | v0.5 |
| No generated standalone TypeScript runtime | Generated TypeScript calls the local HTTP API. | v0.2 decision |
| `Unknown model class: ...` | Only tabular model classes can load. | v0.5 |
| `Invalid prediction input: ...` | Intentional validation after the repair. | documented in Troubleshooting |

## Audit commands and outputs

```bash
tam train --data ./datasets/houses.csv --target price --epochs 1 --device cpu
# Training complete!

tam predict --model <model-id> --input '{"sqft":2000,"bedrooms":3,"bathrooms":2,"age_years":10,"garage":1}'
# {"prediction": -1.218005}
```

The numeric prediction is model-run dependent. The command shape, stored model, and JSON response are verified.
