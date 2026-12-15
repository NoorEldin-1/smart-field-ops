# 01 — Framework

| Layer | Choice | Why |
| --- | --- | --- |
| Monorepo | pnpm 9 workspaces + Turborepo, Node 22 | One repo, cached builds, shared types |
| Rules and data | NestJS 11, Prisma 6, PostgreSQL 16 | Every business rule (SLA, stock, dispatch, severity) in one typed, testable service |
| Scheduling | `@nestjs/schedule` | Hold expiry, SLA escalation, detector ticks |
| Live updates | Server-sent events from NestJS | One-way push is all the screens need; no extra broker |
| AI service | Python 3.12, FastAPI, Pydantic 2, uv | AI SDKs are best in Python; Pydantic validates the model's structured output |
| AI provider | Claude (`claude-sonnet-5-5` for triage and diagnosis, `claude-haiku-5-5` for short wording), behind `AiProvider` | Owner's preference; swappable for cost or data residency |
| Speech-to-text | OpenAI Whisper, behind `SpeechProvider` | Claude has no speech-to-text |
| Web | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, next-intl | SSR, Arabic and English routes, design tokens from the reference |
| 3D | three.js via react-three-fiber | Sensor lab only, lazy-loaded |
| Charts | Recharts | Signal charts in Asset Pulse |
| Shared contracts | zod in `packages/shared` | One schema for API, AI and web |
| Tests | Jest (api), Vitest (web, shared), pytest (ai), Playwright (E2E) | |
| Delivery | Docker, GitHub Actions | Heavy work runs in CI, not on the laptop |

## Principles

- **The AI reads and writes; the system decides.** The AI service never writes to the database. The API validates everything it returns.
- **Works without AI.** Every AI route has a rule-based path. Results carry `source: "ai" | "rules"`.
- **The provider is never named on screen.** The UI says "AI model".
- **Arabic and English.** Logical CSS only; a missing Arabic string fails CI.
