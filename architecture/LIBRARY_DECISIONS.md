# Library decisions

This record keeps dependency decisions reviewable. A library is added only when it removes real product complexity and is verified against the current codebase.

| Area | Decision | Status | Reason |
| --- | --- | --- | --- |
| Tabular ingestion | Polars | Adopted | Fast local reads for CSV, TSV, JSONL, and Parquet. |
| Direct dataset links | Pooch | Adopted | Caches HTTP/FTP downloads through a maintained data-download utility. tam retains a size limit and validates archives before training. |
| Large dataset previews | DuckDB | Adopted | Read-only, bounded SQL runs directly against source files. |
| Studio assistant UI | assistant-ui with Vercel AI SDK | Adopted | Provides streamed React chat with an explicit browser-session BYOK boundary. |
| Image loading and training | Pillow and PyTorch | Adopted | Maintained local image decoding with a small trainable baseline. |
| Python to TypeScript schema generation | `jsonschema-ts` | Evaluate later | It converts Pydantic JSON Schema through `json-schema-to-typescript`, but needs Node and currently has a very small public adoption signal. Use after tam exposes stable Pydantic request and response models. |
| Python and TypeScript RPC | `pyrpc-core[fastapi]` | Do not adopt yet | It can generate FastAPI to TypeScript RPC types, but it would replace the existing REST and OpenAPI contract. Evaluate only after the current API reference and client contract are stable. |
| Remote inference | HTTP endpoint configuration | Adopted in generated TypeScript client | The generated client defaults to local FastAPI and accepts an explicit base URL for a deployed tam API. |
| Hugging Face model import | `huggingface_hub` | Existing, limited | Import downloads public Hub snapshots. It does not make arbitrary Hub models compatible with tam inference. |
| Hosted model deployment | Hugging Face Inference Endpoints or Spaces | Planned | Requires artifact packaging, authentication, endpoint lifecycle, and a compatibility contract. |
| Remote training | Google Colab notebook handoff | Planned | A reproducible notebook is the lowest-friction first option. Managed remote execution needs job state, secret handling, and artifact sync. |
| Hugging Face fine-tuning | `transformers`, `datasets`, `accelerate`, and `peft` | Planned | These are the maintained Hugging Face building blocks for task adapters and efficient fine-tuning. Add them as an optional extra only after tam has a source-model and artifact contract. |
| Hugging Face publication | `huggingface_hub` | Planned | `HfApi.upload_folder` can publish a verified tam artifact. Publishing alone is not deployment, so it follows the artifact contract. |
| Managed Hugging Face serving | Inference Endpoints | Planned | Suitable only after a custom tam serving image and endpoint lifecycle API exist. It is managed infrastructure, not a local fallback. |
| NVIDIA production serving | Triton Inference Server | Evaluate later | A strong option for GPU batching once tam exports a verified ONNX or TorchScript artifact. Do not add a client before export compatibility exists. |
| Assistant providers | Vercel AI SDK provider packages | Planned extension | The existing OpenAI BYOK route can gain Anthropic and xAI providers behind the same browser-session key boundary. Codex uses the OpenAI provider. These are assistant providers, not training backends. |

## Current deployment contract

`tam server --host 0.0.0.0 --port 8000` exposes the local FastAPI server. The generated TypeScript client defaults to `http://127.0.0.1:8000` and can be constructed with a deployed API base URL. This is usable when the caller deploys the tam API and model storage as one service.

There is no first-party `tam deploy` command yet. Uploading a model to Hugging Face does not make it inferable until tam defines and verifies the deployment artifact and serving image.

## Delivery order

1. Preserve source metadata for CSV, TSV, JSONL, Parquet, and image-folder datasets, with explicit validation before training.
2. Define one portable artifact: weights, preprocessing, label map, input schema, provenance, and a tam runtime version.
3. Add optional Hugging Face fine-tuning adapters using `transformers`, `datasets`, `accelerate`, and `peft`. A selected Hub model must state its supported task and preprocessing before it can be trained.
4. Package the existing FastAPI server into a reproducible local or self-hosted container. This remains the first deploy target.
5. Add explicit Hub publication for a verified artifact, then a managed Hugging Face endpoint adapter only after the custom serving image works.
6. Publish a Colab notebook that trains into the same artifact contract. It is a user-run environment, not a managed remote job service.
7. Consider Triton only after tam has tested ONNX or TorchScript exports. It is not a replacement for the local API today.

The assistant follows a separate track: retain the current OpenAI BYOK implementation, then add Anthropic and xAI through official Vercel AI SDK providers after each provider is validated with the same session-only key handling.
