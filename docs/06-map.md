# 06 — System map

```mermaid
flowchart LR
  Browser[Web - Next.js :3000] -->|REST + SSE| API[API - NestJS :4000]
  Public[Public QR form] --> API
  API -->|HTTP| AI[AI service - FastAPI :8000]
  AI -.optional key.-> Claude[(Claude API)]
  AI -.optional key.-> Whisper[(Whisper API)]
  API --> PG[(PostgreSQL)]
  API --> Uploads[(uploads/)]
  Sensors[Simulator / real devices] -->|ingest| API
```

## Person reports

```mermaid
sequenceDiagram
  participant W as Worker (report / public form)
  participant API as API (NestJS)
  participant AI as AI service
  participant DB as Postgres
  participant UI as Supervisor screens
  W->>API: POST /reports (photo, audio, text, site)
  API->>AI: POST /transcribe (audio)
  AI-->>API: text, language, source
  API->>AI: POST /triage (photo, text)
  AI-->>API: TriageResult (ai or rules)
  API->>API: validate, SLA from table, needsReview < 0.6
  API->>DB: transaction: ticket, match + reserve parts, PR lines, pick technician, messages, events
  API-->>W: ticket code, priority, tracking link
  API-->>UI: SSE ticket.created
```

## Machine reports (Stage 2)

```mermaid
sequenceDiagram
  participant S as Sensor / twin
  participant API as API (ingest + detector)
  participant AI as AI service
  participant UI as Supervisor screens
  S->>API: readings every 5 s
  API->>API: detector (5 layers), health score
  API-->>UI: SSE alert.opened
  API->>AI: POST /diagnose (findings, patterns)
  AI-->>API: summary, causes, steps (ai or rules)
  API->>API: work order from pattern parts (same createFromTriage)
  API-->>UI: SSE ticket.created
```
