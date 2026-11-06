# tam architecture

This folder is the version-controlled architecture source of truth. It documents what exists now and separates planned work from shipped behavior.

## Current container view (v0.1.0)

```mermaid
flowchart LR
  user[Developer] --> cli[tam CLI]
  user --> studio[Studio: Next.js]
  studio --> api[FastAPI]
  cli --> services[Service layer]
  api --> services
  services --> core[Dataset, trainer, model runtime]
  core --> storage[(~/.tam datasets and models)]
  data[Local files] --> core
```

The CLI and API both call the same service layer. Studio is a local web client of the API. Trained-model files and metadata live on the local filesystem.

## Planned boundaries

- A chat/BYOK service is planned for v0.3. It must be optional, keep provider keys encrypted at rest, and never send dataset contents without an explicit user action.
- Hosted inference, remote execution, and team sharing are not part of v0.1.

## Diagrams as code

`workspace.dsl` is a C4/Structurizr model. Use Structurizr Lite or the CLI to render it. The [live baseline board](https://www.tldraw.com/f/bEYvOiCpJoZ-U3ElbpeRz) supplements this repository source.
