import json
import re

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.providers.base import NotAvailable, get_provider
from app.routes.diagnose import NUMBER, PROVIDER_NAMES, allowed_numbers
from app.rules.planner import plan

router = APIRouter()

PLAN_SYSTEM = """You plan tool calls for a facilities-management assistant. Pick at most 4 calls from the allowed tools
that answer the user's question. Use only argument names shown in the tool list. Never invent ticket codes or asset tags:
copy them from the question. The question may be in any language or dialect.
Use reassign_ticket when the user asks to move, transfer, give or assign a ticket to someone (for example
"move", "give", "انقل", "حوّل", "اعطي", "خلي ... يمسك"), with the ticket code and the technician name as written.
Questions about which tickets are urgent, critical or late, or who owns them, need list_tickets or sla_risk.
Use draft_purchase when the user asks to buy or order a part. Otherwise never use these two actions."""

ACTIONS = {"reassign_ticket", "draft_purchase"}

ANSWER_SYSTEM = """You answer a facilities-management supervisor in {language}, in at most 4 short sentences,
using only the tool results JSON. Lead with what needs action. Use only numbers, codes and names from the results,
written with Western digits (0-9). Never add a number, a date or a promise. Do not mention yourself or any software.
Never write a JSON key or a raw status word such as OPEN or CRITICAL; say it in {language} words.
{names}"""

NAMES = {
    "Arabic": "Use the Arabic fields (nameAr, siteAr, titleAr) for names, and write any English-only text in Arabic. "
    "Keep codes such as TKT-2026-001, SKUs and asset tags as they are.",
    "English": "Use the English fields for names.",
}


class Tool(BaseModel):
    name: str
    description: str = ""
    args: list[str] = []


class PlanIn(BaseModel):
    message: str = Field(max_length=1000)
    history: list[dict] = []
    tools: list[Tool]


class Call(BaseModel):
    name: str
    args: dict[str, str]


class AiPlan(BaseModel):
    calls: list[Call]


class AnswerIn(BaseModel):
    message: str = Field(max_length=1000)
    results: list[dict]
    lang: str = "en"


@router.post("/copilot")
async def copilot(body: PlanIn) -> dict:
    names = [t.name for t in body.tools]
    fallback = {"calls": plan(body.message, names), "source": "rules"}
    prompt = json.dumps(
        {"question": body.message, "history": body.history[-4:], "tools": [t.model_dump() for t in body.tools]},
        ensure_ascii=False,
    )
    try:
        r = await get_provider().structured(system=PLAN_SYSTEM, prompt=prompt, schema=AiPlan, max_tokens=400)
    except NotAvailable:
        return fallback
    calls = [c.model_dump() for c in r.calls if c.name in names][:4]
    # An action the rules clearly recognised wins over a plan that missed it.
    if any(c["name"] in ACTIONS for c in fallback["calls"]) and not any(c["name"] in ACTIONS for c in calls):
        return fallback
    # Read-only tools the rules picked are added, so a narrow plan still gets the facts it needs.
    for c in fallback["calls"]:
        if c["name"] not in ACTIONS and c not in calls and len(calls) < 4:
            calls.append(c)
    upper = body.message.upper()
    # Identifiers must come from the question, never from the model.
    if not calls or any(re.search(r"\d", v) and v.upper() not in upper for c in calls for v in c["args"].values()):
        return fallback
    return {"calls": calls, "source": "ai"}


@router.post("/copilot/answer")
async def answer(body: AnswerIn) -> dict:
    language = "Arabic" if body.lang == "ar" else "English"
    try:
        text = await get_provider().write(
            system=ANSWER_SYSTEM.format(language=language, names=NAMES[language]),
            prompt=json.dumps({"question": body.message, "results": body.results}, ensure_ascii=False),
            max_tokens=350,
        )
    except NotAvailable:
        return {"text": "", "source": "rules"}
    allowed = allowed_numbers([body.results, body.message])
    if not text or PROVIDER_NAMES.search(text) or any(n not in allowed for n in NUMBER.findall(text)):
        return {"text": "", "source": "rules"}
    return {"text": text, "source": "ai"}
