## What
<!-- One or two sentences. What does this PR do? One PR, one thesis. -->

## Why
<!-- The problem or motivation. Link the issue: Closes #123 -->

## Changes
<!-- Bullet the meaningful changes, grouped by area. Skip trivial ones (formatting, renames) unless they're the point. -->
-

## Type
- [ ] Feature
- [ ] Bug fix
- [ ] Refactor (no behavior change)
- [ ] Docs
- [ ] Tests / CI
- [ ] Chore / dependencies

## Area
- [ ] `dataset/`
- [ ] `trainer/`
- [ ] `client/` (generated Python/TS)
- [ ] `server/` (API)
- [ ] `studio/`
- [ ] `cli/`
- [ ] Docs site

## How to test
<!-- Exact commands a reviewer can copy-paste, and what they should see. -->
```bash

```

## Screenshots / output
<!-- Studio UI changes, CLI output, loss curves, generated client snippets. Delete if N/A. -->

## Stack
<!-- Delete if this PR isn't part of a stack. -->
- Position: N of M
- Depends on: #
- Merge bottom-up. Do not merge this before its parent.

## Risk
<!-- What could break? Anything touching dataset loading, training output, or the generated client's public types is a breaking-change risk for users. -->
- Breaking change?  yes / no
- Rollback: <!-- revert is enough / needs migration -->

## Checklist
- [ ] Tests added or updated, and passing locally
- [ ] Docs updated (or not needed because: ___)
- [ ] Errors I added are actionable (say what's wrong and how to fix it)
- [ ] Generated clients still compile (`tam client` output checked) if `client/` changed
- [ ] No unrelated changes mixed in