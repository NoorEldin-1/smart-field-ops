import json
import re

from fastapi import APIRouter
from pydantic import BaseModel

from app.providers.base import NotAvailable, get_provider
from app.rules.diagnosis_templates import template_diagnosis

router = APIRouter()
PROVIDER_NAMES = re.compile(r"claude|anthropic|openai|gpt|whisper", re.IGNORECASE)
NUMBER = re.compile(r"\d+(?:\.\d+)?")

SYSTEM = """You explain a machine alert to a facilities-management technician, in English and in Arabic.
You write only words. The parts, priority, deadline and money are decided elsewhere: never mention them.
- summary: two short sentences on what the readings show and the most likely cause.
- causes: pattern ids from the allowed list only, most likely first. Empty if none fits.
- steps: up to 5 short inspection steps, in order. Same steps in both languages.
- safety: one short sentence.
Use only numbers that appear in the facts. Never add a number, a date or a promise.
Standard technical Arabic (مبرّد، وحدة مناولة الهواء، وحدة تبريد غرفة الخوادم). Do not mention yourself or any software."""


class DiagnoseIn(BaseModel):
    asset: dict
    findings: list[dict]
    patterns: list[str]
    facts: dict
    lang: str = "both"


class AiDiagnosis(BaseModel):
    summaryEn: str
    summaryAr: str
    causes: list[str]
    stepsEn: list[str]
    stepsAr: list[str]
    safetyEn: str
    safetyAr: str


def allowed_numbers(facts: object) -> set[str]:
    out = {"1", "2", "3", "4", "5"}

    def add(v: object) -> None:
        if isinstance(v, bool):
            return
        if isinstance(v, (int, float)):
            out.update({str(v), str(round(v)), f"{v:.1f}", f"{v:.2f}"})
        elif isinstance(v, str):
            out.update(NUMBER.findall(v))
        elif isinstance(v, dict):
            for x in v.values():
                add(x)
        elif isinstance(v, list):
            for x in v:
                add(x)

    add(facts)
    return out


def problems(d: dict, patterns: list[str], facts: dict, asset: dict) -> str | None:
    text = "\n".join([d["summaryEn"], d["summaryAr"], *d["stepsEn"], *d["stepsAr"], d["safetyEn"], d["safetyAr"]])
    if PROVIDER_NAMES.search(text):
        return "provider name"
    if any(c not in patterns for c in d["causes"]):
        return "cause outside the matched patterns"
    allowed = allowed_numbers([facts, asset.get("tag", "")])
    extra = [
        n for n in NUMBER.findall(text) if n not in allowed and str(float(n)).rstrip("0").rstrip(".") not in allowed
    ]
    if extra:
        return f"numbers not in the facts: {extra}"
    if len(d["stepsEn"]) > 5 or len(d["stepsAr"]) > 5:
        return "too many steps"
    return None


@router.post("/diagnose")
async def diagnose(body: DiagnoseIn) -> dict:
    fallback = template_diagnosis(body.asset, body.findings, body.patterns)
    prompt = json.dumps(
        {"asset": body.asset, "findings": body.findings, "allowed_causes": body.patterns, "facts": body.facts},
        ensure_ascii=False,
    )
    try:
        r = await get_provider().structured(system=SYSTEM, prompt=prompt, schema=AiDiagnosis, max_tokens=1200)
    except NotAvailable:
        return fallback
    d = r.model_dump()
    d["stepsEn"], d["stepsAr"] = d["stepsEn"][:5], d["stepsAr"][:5]
    if problems(d, body.patterns, body.facts, body.asset):
        return fallback
    return {**d, "source": "ai"}
