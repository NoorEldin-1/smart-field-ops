# Security

## Reporting a problem

Please do not open a public issue. Email the maintainers through the contact on the GitHub profile of
`NoorEldin-1`, with steps to reproduce. We answer within 5 working days.

## What the product does

- **Input:** every request body is checked with a zod schema; unknown fields are dropped and bad values get a 400.
- **Uploads:** photos, videos, voice notes and PDFs only, checked by type and size (20 MB each, 60 MB for video,
  5 files), stored under `uploads/` with random names; the original file name is never used on disk.
- **Public form:** rate limited per address; the tracking link uses an unguessable token.
- **Ingest:** `/ingest` needs `x-api-key` equal to `INGEST_API_KEY`, compared in constant time; closed when unset.
- **CORS:** only the origins in `WEB_ORIGIN`.
- **Secrets:** only from environment variables (`.env`, never committed). AI keys live only in the `ai` service.
- **Logs:** phone numbers are masked before they are written.
- **Demo routes:** `/demo/*` returns 404 when `DEMO_MODE=false`; production runs with it off.
- **AI output:** never trusted for parts, priority, deadlines or money; numbers and causes are checked against the
  facts and the rules take over when a check fails.

## Checks in CI

`pnpm audit --prod` and `pip-audit` on every push, CodeQL for TypeScript and Python weekly and on pull requests.
