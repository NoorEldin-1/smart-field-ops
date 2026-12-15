# 04 — Tests

| Level | Tool | Where | What |
| --- | --- | --- | --- |
| Unit (api) | Jest | `apps/api/src/**/*.spec.ts` | Pure rules: SLA, lifecycle, part matcher, technician choice |
| Integration (api) | Jest + Postgres | `apps/api/test/*.int-spec.ts` | Seed, reservations under concurrency, hold expiry, ticket creation |
| Unit (web, shared) | Vitest | `**/*.test.ts` | Iso engine, helpers, schemas |
| AI service | pytest | `services/ai/tests` | Rule triage in six languages, route fallback |
| i18n | Node script | `apps/web/scripts/check-i18n.mjs` | Every English key has a non-empty Arabic value |
| E2E | Playwright, sharded ×4 | `e2e/` | Demo stories end to end on `docker compose`, `AI_MODE=rules` |

## CI rules that block a merge

- `ci / node`: lint, typecheck, unit + integration tests, build.
- `ci / python`: ruff + pytest.
- `ci / i18n`: no missing Arabic.
- `e2e`: required on PRs into `staging` and `main`.

## Local runs

Single test file only, e.g. `pnpm --filter api exec jest src/tickets/sla.spec.ts` or `uv run pytest tests/test_triage_rules.py -q`. Full suites run in Actions.
