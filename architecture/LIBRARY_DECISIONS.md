# Library decisions

This record keeps dependency decisions reviewable. A library is added only when it removes real product complexity and is verified against the current codebase.

| Area | Decision | Status | Reason |
| --- | --- | --- | --- |
| Tabular ingestion | Polars | Adopted | Fast local reads for CSV, TSV, JSONL, and Parquet. |
| Large dataset previews | DuckDB | Adopted | Read-only, bounded SQL runs directly against source files. |
| Studio assistant UI | assistant-ui with Vercel AI SDK | Adopted | Provides streamed React chat with an explicit browser-session BYOK boundary. |
| Image loading and training | Pillow and PyTorch | Adopted | Maintained local image decoding with a small trainable baseline. |
| Python to TypeScript schema generation | `jsonschema-ts` | Evaluate later | It converts Pydantic JSON Schema through `json-schema-to-typescript`, but needs Node and currently has a very small public adoption signal. Use after tam exposes stable Pydantic request and response models. |
| Python and TypeScript RPC | `pyrpc-core[fastapi]` | Do not adopt yet | It can generate FastAPI to TypeScript RPC types, but it would replace the existing REST and OpenAPI contract. Evaluate only after the current API reference and client contract are stable. |
| Remote inference | HTTP endpoint configuration | Adopted in generated TypeScript client | The generated client defaults to local FastAPI and accepts an explicit base URL for a deployed tam API. |
| Hugging Face model import | `huggingface_hub` | Existing, limited | Import downloads public Hub snapshots. It does not make arbitrary Hub models compatible with tam inference. |
| Hosted model deployment | Hugging Face Inference Endpoints or Spaces | Planned | Requires artifact packaging, authentication, endpoint lifecycle, and a compatibility contract. |
| Remote training | Google Colab notebook handoff | Planned | A reproducible notebook is the lowest-friction first option. Managed remote execution needs job state, secret handling, and artifact sync. |

## Current deployment contract

`tam server --host 0.0.0.0 --port 8000` exposes the local FastAPI server. The generated TypeScript client defaults to `http://127.0.0.1:8000` and can be constructed with a deployed API base URL. This is usable when the caller deploys the tam API and model storage as one service.

There is no first-party `tam deploy` command yet. Uploading a model to Hugging Face does not make it inferable until tam defines and verifies the deployment artifact and serving image.
