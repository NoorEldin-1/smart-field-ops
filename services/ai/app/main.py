import logging

from fastapi import FastAPI

from app.providers.base import get_provider, get_speech
from app.routes import briefing, transcribe, triage

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")

app = FastAPI(title="Smart Field-Ops AI service", version="0.1.0")
app.include_router(triage.router)
app.include_router(transcribe.router)
app.include_router(briefing.router)


@app.get("/health")
def health() -> dict:
    return {
        "ai": "live" if get_provider().name == "ai" else "rules",
        "speech": "live" if get_speech().name == "live" else "off",
    }
