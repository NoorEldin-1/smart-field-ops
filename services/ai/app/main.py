import logging

from fastapi import FastAPI

from app.providers.base import get_provider, get_speech
from app.routes import briefing, copilot, diagnose, transcribe, triage

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")

app = FastAPI(title="Smart Field-Ops AI service", version="0.1.0")
app.include_router(triage.router)
app.include_router(transcribe.router)
app.include_router(briefing.router)
app.include_router(diagnose.router)
app.include_router(copilot.router)


@app.get("/health")
def health() -> dict:
    return {
        "ai": "live" if get_provider().name == "ai" else "rules",
        "speech": "live" if get_speech().name == "live" else "off",
    }
