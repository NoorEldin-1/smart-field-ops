# 03 — Standard operating procedure

## Branches

| Branch | Purpose | Who writes |
| --- | --- | --- |
| `dev` | Integration; every feature lands here | PRs only |
| `staging` | Release candidate, client demo | PR from `dev` |
| `main` | Released, tagged versions | PR from `staging` |

## Daily flow

1. Branch from `dev`: `feat/<short-name>`, `fix/<short-name>`, `chore/<short-name>`.
2. Commit with Conventional Commits (`feat(api): ...`, `fix(web): ...`, `docs: ...`).
3. Open a PR into `dev`. CI must be green. Squash merge.

## Release

1. PR `dev` → `staging`. CI and E2E green. Demo check on staging.
2. PR `staging` → `main`. Tag `vX.Y.Z`. Images are built and pushed to GHCR.

## Rules

- No secrets in the repo. Keys live in `.env` files (gitignored) and GitHub secrets.
- Heavy work (full test suites, E2E, Docker builds, Lighthouse) runs on GitHub Actions, not on a laptop.
- Every change that touches a rule gets a unit test for that rule.
