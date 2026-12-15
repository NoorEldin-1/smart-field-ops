import json
import re

from fastapi import APIRouter

from app.providers.base import NotAvailable, get_provider

router = APIRouter()
PROVIDER_NAMES = re.compile(r"claude|anthropic|openai|gpt|whisper", re.IGNORECASE)

SYSTEM = """You write the operations briefing for a facilities-management supervisor.
Write exactly 3 short sentences in plain English from the facts JSON. Lead with what needs action now.
Use only numbers, codes and names that appear in the facts. Never add a number, a date or a promise.
Do not mention yourself or any software."""


@router.post("/briefing")
async def briefing(facts: dict) -> dict:
    try:
        text = await get_provider().write(system=SYSTEM, prompt=json.dumps(facts, ensure_ascii=False), max_tokens=300)
    except NotAvailable:
        return {"text": "", "source": "rules"}
    if not text or PROVIDER_NAMES.search(text):
        return {"text": "", "source": "rules"}
    # The API re-checks every number against the facts before using this text.
    return {"text": text, "source": "ai"}
