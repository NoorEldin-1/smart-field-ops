# Runbook

How to run, reset, back up and connect Smart Field-Ops. Everything runs from `docker-compose.yml`.

## 1. Environment

Copy `.env.example` to `.env` on the server and fill it in. `.env` is never committed.

| Variable | What it does |
| --- | --- |
| `POSTGRES_PASSWORD` | Database password. Change it on any shared server. |
| `ANTHROPIC_API_KEY` | **Paste the Claude key here.** Turns on photo-and-words triage, diagnosis, briefing and Ask Field-Ops. Empty = rules. |
| `OPENAI_API_KEY` | **Paste the OpenAI key here.** Used only to transcribe voice notes. Empty = voice notes are kept but not transcribed. |
| `AI_MODE` | `auto` (use a model when its key exists) or `rules` (never call a model; CI uses this). |
| `AI_TRIAGE_MODEL`, `AI_WRITE_MODEL` | Optional model overrides. Defaults: Sonnet for triage, Haiku for the short texts (cheapest). |
| `DEMO_MODE` | `true` shows the Demo lab, scenarios and reset. `false` hides every `/demo` route (404). |
| `WEB_ORIGIN` | The web address the API accepts requests from (CORS). |
| `NEXT_PUBLIC_API_URL` | The API address the browser calls. Baked in when the web image is built. |
| `INGEST_API_KEY` | Secret that real sensors send in `x-api-key`. Empty = `/ingest` is closed. |
| `BACKUP_REMOTE`, `BACKUP_KEEP_DAYS` | Where backups go and how long they stay (see section 5). |

The keys are read only by the `ai` service. After adding or changing a key: `docker compose up -d ai`.
The screens show "AI model" when a model answered and "Rules" when the rules did.

## 2. First start

```bash
cp .env.example .env            # then edit it
docker compose up -d --build --wait
docker compose exec -T api node dist/prisma/seed.js   # demo data: 5 sites, 20 machines, 93 sensors
```

Open `http://<host>:3000`. The API runs its database migrations each time it starts.
With `DEMO_MODE=true` the simulator fills 72 hours of history in the background on first start.

## 3. Reset the demo

Settings → "Demo data" → "Reset demo data", or `curl -X POST http://<host>:4000/demo/reset`.
The same card runs the six scenarios of the demo story (three spoken reports, bearing wear, blocked
drain on autopilot, night waste); each opens the screen that shows it.

## 4. Update

```bash
git pull && docker compose up -d --build --wait
```

Or run the `deploy` workflow in GitHub Actions (staging or production). It stays off until the
repository variable `DEPLOY_ENABLED` is `true` and the environment has the secrets `DEPLOY_HOST`,
`DEPLOY_USER`, `DEPLOY_KEY`, `DEPLOY_PATH` and the variable `HEALTH_URL`. It takes a backup first.

## 5. Backups and restore

See `ops/backup/README.md`. In short: a nightly cron runs `ops/backup/backup.sh`; `restore.sh latest`
puts the newest dump back. The `backup-restore-test` workflow proves the round trip every month.

## 6. Connect a real sensor

Gateways post readings to the same entrance the simulator uses:

```bash
curl -X POST http://<host>:4000/ingest \
  -H "content-type: application/json" -H "x-api-key: $INGEST_API_KEY" \
  -d '{"readings":[{"sensorId":"<sensor id>","value":7.4,"at":"2027-01-10T09:00:00Z"}]}'
```

- `GET /assets/<TAG>` lists each sensor of a machine with its id and limits.
- Up to 5,000 readings per call. Values outside the sensor's range are stored as bad quality; when most readings are bad the detector raises a sensor alert.
- Once a machine has real readings, stop its simulated twin: add `SIMULATOR: "off"` to the `api` environment in `docker-compose.yml` when every machine is real.
- Limits can be changed on the asset page; they apply from the next check.

## 7. Site QR codes

Settings → "QR codes per site": each site has a printable QR that opens the public form for that
site (`/r/<SITE>`). Print, laminate and stick one at each plant room and reception.

## 8. Health

- `GET :4000/sites` answers when the API and database are up (used by the container health check).
- `GET :4000/ai/health` says whether the AI service uses a model (`live`) or the rules.
- `GET :4000/assets/summary` shows the time of the last reading and the last detector run.
- Logs: `docker compose logs -f api ai web`.
