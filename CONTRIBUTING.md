# Contributing to tam

Thank you for improving tam. Keep changes small, tested, and accurate to the current implementation.

## Development setup

```bash
python3 -m venv .venv
.venv/bin/pip install -e '.[dev]'
cd studio && npm install
```

Run Python tests with `pytest -q tests`. Build Studio with `cd studio && npm run build`.

## Repository map

- `src/` contains the Python package, services, server routes, and trainers.
- `cli/` contains the command line entry point.
- `studio/` is the local Next.js product UI.
- `docs/` is the farming-labs documentation site.
- `tests/` contains Python tests that mirror the source areas.
- `architecture/` documents system boundaries and the C4 model.

## Pull requests

Use the pull request template. Include tests with behavior changes. Do not document unverified commands or features as supported. Keep generated files out of commits unless they are intentional project artifacts.

Use conventional commits such as `feat: add image training` or `fix: reject unsafe dataset SQL`. The project keeps `tam` lowercase in user-facing copy.
