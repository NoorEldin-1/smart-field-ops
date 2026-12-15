import json
import re

from fastapi import APIRouter

from app.providers.base import NotAvailable, get_provider

router = APIRouter()
PROVIDER_NAMES = re.compile(r"claude|anthropic|openai|gpt|whisper", re.IGNORECASE)

SYSTEM = """You write the operations briefing for a facilities-management supervisor.
Write exactly 3 short sentences in plain {language} from the facts JSON. Lead with what needs action now.
Use only numbers, codes and names that appear in the facts, written with Western digits (0-9).
Never add a number, a date or a promise.
Never write a JSON key or field name (such as criticalOpen or activeTickets); say what it means in words.
{names}
Do not mention yourself or any software."""

NAMES = {
    "Arabic": "Use the Arabic fields (nameAr, siteAr, titleAr) for names. If an item only has an English name, "
    "write it in Arabic words. Keep codes such as TKT-2026-001 and asset tags as they are.",
    "English": "Use the English fields (name, site, titleEn) for names.",
}


@router.post("/briefing")
async def briefing(facts: dict) -> dict:
    language = "Arabic" if facts.pop("language", "en") == "ar" else "English"
    try:
        text = await get_provider().write(
            system=SYSTEM.format(language=language, names=NAMES[language]),
            prompt=json.dumps(facts, ensure_ascii=False),
            max_tokens=300,
        )
    except NotAvailable:
        return {"text": "", "source": "rules"}
    if not text or PROVIDER_NAMES.search(text):
        return {"text": "", "source": "rules"}
    # The API re-checks every number against the facts before using this text.
    return {"text": text, "source": "ai"}
