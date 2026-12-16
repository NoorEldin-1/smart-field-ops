# Smart Field-Ops AI

From a photo or a sensor reading to a technician who arrives with the right part.

AI platform for facilities management: multilingual fault intake, AI triage, storehouse reservation,
technician dispatch with SLA, and Asset Pulse machine monitoring.

- `design/` — the design reference (`design-reference.html`)
- `docs/` — technical docs (Phase 2)

Status: Phase 1 / design.

## Deployment

Staging runs on Dokploy as separate services, one per part, each built from its own Dockerfile
(build context = repo root):

- `web` (Next.js) — `apps/web/Dockerfile`, domain `fieldops.staging.autoaimagix.com`, port 3000
- `api` (NestJS) — `apps/api/Dockerfile`, domain `api-fieldops.staging.autoaimagix.com`, port 4000
- `ai` (FastAPI) — `services/ai/Dockerfile`, internal only, port 8000
- `db` — Dokploy-managed Postgres 16

Each service has its own env, logs and deploy. A push to GitLab `main` triggers one webhook per
service; Dokploy watch paths rebuild only the services whose files changed (`apps/web/**`,
`apps/api/**`, `services/ai/**`, plus `packages/**` and `pnpm-lock.yaml` for web and api).

`docker-compose.yml` is for local runs only.
