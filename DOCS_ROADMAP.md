# tam documentation roadmap

Status: active. Do not commit this documentation pass until the review list at the end of this file is approved.

## Release plan

| Version | Outcome | Scope |
| --- | --- | --- |
| v0.1.0 | Usable local tabular MVP | Fresh install, CSV/TSV/JSON/JSONL/Parquet/XLSX tabular loading, classification/regression, CLI, local API, generated Python and TypeScript HTTP clients, accurate docs and CI. |
| v0.2.0 | Reliable local workflow | Model run IDs, feature validation, categorical handling or explicit rejection, Studio/API integration tests, dataset previews, documentation search and error links. |
| v0.3.0 | Assisted workspace | Optional Studio chat with BYOK, encrypted local key storage, provider adapters, consent controls, and no implicit dataset exfiltration. |
| v0.4.0 | Team-ready foundation | `tam.toml`, CI templates, shareable model bundles, authentication and audit design. |
| v0.5.0 | Expanded training | Image/text/audio only after each task has an end-to-end trainer, evaluation, inference client, and guide. |
| v1.0.0 | Stable public release | Platform support matrix, migration policy, security review, release automation, and documented compatibility guarantees. |

## Progressive product work

- [ ] v0.1: replace inherited docs, generated references, `llms.txt`, issue templates, link and command checks, plus exact error troubleshooting.
- [ ] v0.1: publish architecture source in `architecture/` and the design-system contract in `DESIGN_SYSTEM.md`.
- [ ] v0.2: audit Studio against the t3code reference; adopt only focused primitives and preserve the local-first workflow.
- [ ] v0.2: add blog, changelog, terms, privacy, and security pages with an owner and review date.
- [ ] v0.3: evaluate `assistant-ui` + Vercel AI SDK for chat; do not add chat until its threat model and BYOK UX are reviewed.
- [ ] v0.4: add GitHub release automation, CodeQL/dependency review, conventional issue forms, CODEOWNERS, and a security policy.

## Checkpoint 0 - establish the source of truth

- [x] Read the existing farming-labs docs configuration, layout, content format, and theme entry points.
- [x] Inspect the existing Studio work and the referenced OpenCode session.
- [ ] Run every public `tam` command and capture its real help and representative output.
- [ ] Exercise the FastAPI OpenAPI schema and all available endpoints against the shipped sample data.
- [ ] Record every user-facing error string and the README claims that cannot be verified.

## Checkpoint 1 - documentation foundations

- [ ] Replace inherited example documentation with tam information architecture.
- [ ] Keep the existing framework and landing page route intact.
- [x] Make docs and Studio share the tam logo treatment and use it for the Studio favicon.
- [ ] Add version-verification metadata, Edit links, search-friendly titles, and agent-readable `llms.txt` files.

## Checkpoint 2 - task-first content

- [ ] Introduction and a tested under-five-minute quickstart.
- [ ] Concepts and guides only for verified working task types.
- [ ] Clients, CLI, API, Studio, Teams, troubleshooting, status, contributing, and FAQ.
- [ ] Move unavailable features to Status as planned or experimental.

## Checkpoint 3 - generated references and automation

- [ ] Generate CLI reference from captured `--help` output.
- [ ] Generate API reference from the local OpenAPI schema, with verified curl examples.
- [ ] Add docs checks: links, extracted command smoke tests, and generated-reference drift.
- [ ] Add issue templates for bug reports and questions.

## Checkpoint 4 - verification and review handoff

- [x] Build the docs and Studio apps.
- [ ] Run the docs checks and relevant Python tests.
- [ ] Review page links, logo/header consistency, and exact error-string coverage.
- [ ] Deliver: changed/created pages, removed/downgraded claims, unverified README claims, and verification failures.

## Current evidence

- The docs app uses `@farming-labs/docs` with file-based MDX under `docs/app/docs` and configuration in `docs/docs.config.tsx`.
- The current docs content is the framework's Better Auth/example content and must be replaced, not amended.
- Existing uncommitted Studio/API work predates this pass and must be preserved.
- Studio now uses the landing page's tam mark in its sidebar and app icon. The docs header is configured as `tam` and points to the same repository.
- `studio npm run build` and `docs npm run build` passed on 2026-11-06.
- Python runtime verification is pending a PyTorch installation. The project dependency resolves to a large CUDA-enabled PyTorch distribution in this environment.
- A fresh editable install was tested in a temporary CPU-only virtual environment. Its `tam` entry point fails with `ModuleNotFoundError: No module named 'cli'`, so a fresh-machine quickstart is not currently possible without a packaging fix.
- No commit will be created as part of this pass.
