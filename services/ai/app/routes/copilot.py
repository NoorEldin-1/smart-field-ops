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
copy them from the question. reassign_ticket and draft_purchase only when the user clearly asks for that action."""

ANSWER_SYSTEM = """You answer a facilities-management supervisor in {language}, in at most 4 short sentences,
using only the tool results JSON. Lead with what needs action. Use only numbers, codes and names from the results,
written with Western digits (0-9). Never add a number, a date or a promise. Do not mention yourself or any software."""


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
            system=ANSWER_SYSTEM.format(language=language),
            prompt=json.dumps({"question": body.message, "results": body.results}, ensure_ascii=False),
            max_tokens=350,
        )
    except NotAvailable:
        return {"text": "", "source": "rules"}
    allowed = allowed_numbers([body.results, body.message])
    if not text or PROVIDER_NAMES.search(text) or any(n not in allowed for n in NUMBER.findall(text)):
        return {"text": "", "source": "rules"}
    return {"text": text, "source": "ai"}
