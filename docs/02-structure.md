# 02 — Structure

```
smart-field-ops/
  apps/
    api/                    NestJS: rules, data, SSE
      prisma/schema.prisma
      prisma/seed/          sites, technicians, parts, assets, sensors (JSON)
      src/
        settings/           settings table + cache
        tickets/            create, lifecycle, list, SLA
        triage/             calls ai service, validates, falls back
        storehouse/         matcher, reservations, holds, purchase requests
        dispatch/           technician selection, dispatch log, channels
        public-intake/      public form endpoint + tracking
        assets/ simulator/ detector/ alerts/   (Stage 2: Asset Pulse)
        briefing/           command-center summary
        copilot/            Ask Field-Ops tools
        events/             SSE hub
        demo/               reset, scenarios
    web/                    Next.js
      src/app/[locale]/(app)/         supervisor screens
      src/app/[locale]/r/[siteCode]/  public report form
      src/app/[locale]/t/[token]/     public tracking page
      src/components/                 ui kit from the design reference
      messages/en.json, messages/ar.json
  services/
    ai/                     FastAPI
      app/providers/        AiProvider, SpeechProvider, NullProvider
      app/rules/            keyword triage, templates
      app/routes/           triage, transcribe, briefing, ...
      tests/
  packages/
    shared/                 zod schemas + TS types
  e2e/                      Playwright specs
  design/design-reference.html
  docs/
  .github/workflows/
  docker-compose.yml
```

## Naming

- Files: `kebab-case` (TS), `snake_case` (Python).
- Classes and React components: `PascalCase`. Functions and variables: `camelCase` (TS), `snake_case` (Python).
- Enums: `UPPER_SNAKE`.
- Codes: tickets `TKT-YYYY-NNN`, alerts `ALR-YYYY-NNN`, purchase requests `PR-YYYY-NNN`.
- Settings keys: dotted, e.g. `sla.CRITICAL.minutes`, `hold.hours`, `triage.reviewBelow`.
- i18n keys: `screen.section.item`.
