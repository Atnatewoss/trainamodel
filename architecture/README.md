# tam architecture

This folder is the version-controlled architecture source of truth. It documents what exists now and separates planned work from shipped behavior.

## Current container view

```mermaid
flowchart LR
  user[Developer] --> cli[tam CLI]
  user --> studio[Studio: Next.js]
  studio --> api[FastAPI]
  studio --> assistant[Next.js BYOK chat route]
  assistant --> provider[OpenAI API]
  cli --> services[Service layer]
  api --> services
  services --> core[Dataset, trainer, model runtime]
  core --> storage[(~/.tam datasets and models)]
  data[Local files] --> core
```

The CLI and API both call the same service layer. Studio is a local web client of the API. Trained-model files and metadata live on the local filesystem. Studio can also host an optional assistant route. It receives an OpenAI key per request from browser session storage and does not persist it. The assistant receives chat messages only, never dataset rows automatically.

## Planned boundaries

- Image classification is supported for labelled image folders and manifests. Audio classification remains planned.
- DuckDB powers bounded, read-only previews for CSV, TSV, JSON, JSONL, and Parquet files. It runs directly against the source file instead of first loading it through pandas.
- BYOK currently supports OpenAI in Studio. Provider expansion, saved keys, and intentional metadata attachments are planned. Keys must not be persisted by tam without explicit storage and encryption design.
- Hosted inference, remote execution, and team sharing are not part of v0.1.

## Diagrams as code

`workspace.dsl` is a C4/Structurizr model. Use Structurizr Lite or the CLI to render it. The [live baseline board](https://www.tldraw.com/f/bEYvOiCpJoZ-U3ElbpeRz) supplements this repository source.

See [library decisions](LIBRARY_DECISIONS.md) for adopted dependencies, rejected options, and the remote training and inference path.
