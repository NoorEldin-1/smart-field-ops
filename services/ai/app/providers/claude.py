"""Claude provider. Server logs may name the provider; the screens never do."""

import base64
import logging
import os
from typing import Literal

import anthropic
from pydantic import BaseModel, Field

from app.media import IMAGE_TYPES, PDF_TYPE
from app.providers.base import NotAvailable

log = logging.getLogger("ai.claude")

TRIAGE_MODEL = os.getenv("AI_TRIAGE_MODEL", "claude-sonnet-5-5")
WRITE_MODEL = os.getenv("AI_WRITE_MODEL", "claude-haiku-5-5")
FALLBACK_BETA = "server-side-fallback-2026-07-01"

TRIAGE_SYSTEM = """You triage facility-maintenance fault reports for a Gulf facilities-management contractor.
Workers report by photo and a short note in Arabic, Gulf dialect, English, Urdu, Hindi, Tagalog or Bengali.
Look at the photo and the words together and return the structured ticket.

Rules:
- Detect the language of the words (ISO code: ar, en, ur, hi, tl, bn).
- Translate faithfully into English and Arabic (standard technical Arabic, e.g. مبرّد for chiller). Titles under 60 characters.
- category: ELECTRICAL, HVAC, PLUMBING or GENERAL. Water dripping from an AC unit is HVAC, not plumbing. Lifts are GENERAL.
- priority:
  CRITICAL: fire risk, sparks, exposed live wires, smoke, active flooding, a floor without power, cooling failure in a server room, people trapped in a lift.
  HIGH: a whole area out of service, a significant leak.
  MEDIUM: one fixture or unit degraded, a slow drip, office comfort.
  LOW: cosmetic.
- confidence 0..1: how sure you are of category and priority. Use below 0.6 when the photo and words are unclear or disagree.
- Fill the inspection form for the category, as name/value pairs:
  ELECTRICAL: panel_id; fault_type (short circuit | breaker trip | wiring damage | lighting | power outage); safety_hazard (high fire risk | exposed live wire | safe to inspect); power_shutdown_needed (true|false); ppe (comma-separated list).
  HVAC: unit_type (split AC | central chiller | package unit | thermostat); fault (not cooling | water leakage | compressor noise | airflow blocked); refrigerant_leak_suspected (true|false); impact (server room critical | office comfort | corridor).
  PLUMBING: fixture (main supply | drainage | valve leak | water heater | sanitary fixture); water_damage (active flooding | slow drip | clogged); main_valve_shutoff (true|false).
  GENERAL: issue (civil | carpentry | doors and locks | lift | painting | cleaning | other); location_detail; safety_concern (true|false); access_restricted (true|false).
  Read IDs (panel, unit, room) and ratings (e.g. 32A) from the photo or the words. Never invent an ID.
- parts: up to 8 spare parts a technician should bring, each a short English search phrase with its rating if known (e.g. "32A circuit breaker"), category, quantity and reason. Do not guess stock or prices.
- reason: one short English sentence saying why this priority."""


class FormField(BaseModel):
    name: str
    value: str


class AiPart(BaseModel):
    search: str
    category: Literal["ELECTRICAL", "HVAC", "PLUMBING", "GENERAL"]
    quantity: int
    reason: str


class AiTriage(BaseModel):
    language: str
    titleEn: str
    titleAr: str
    descriptionEn: str
    descriptionAr: str
    category: Literal["ELECTRICAL", "HVAC", "PLUMBING", "GENERAL"]
    priority: Literal["CRITICAL", "HIGH", "MEDIUM", "LOW"]
    confidence: float
    form_fields: list[FormField] = Field(description="Inspection form for the category as name/value pairs")
    parts: list[AiPart]
    reason: str


BOOL_FIELDS = {
    "power_shutdown_needed",
    "refrigerant_leak_suspected",
    "main_valve_shutoff",
    "safety_concern",
    "access_restricted",
}
LIST_FIELDS = {"ppe"}


def fields_to_dict(fields: list[FormField]) -> dict:
    out: dict = {}
    for f in fields:
        if f.name in BOOL_FIELDS:
            out[f.name] = f.value.strip().lower() in ("true", "yes", "1")
        elif f.name in LIST_FIELDS:
            out[f.name] = [v.strip() for v in f.value.split(",") if v.strip()]
        else:
            out[f.name] = f.value
    return out


class ClaudeProvider:
    name = "ai"

    def __init__(self) -> None:
        self.client = anthropic.AsyncAnthropic(timeout=40.0, max_retries=1)

    async def triage(self, *, text: str, language: str, media: list, site: str) -> dict:
        content: list[dict] = []
        for m in media:
            b64 = base64.b64encode(m.data).decode()
            if m.type in IMAGE_TYPES:
                content.append({"type": "image", "source": {"type": "base64", "media_type": m.type, "data": b64}})
            elif m.type == PDF_TYPE:
                content.append({"type": "document", "source": {"type": "base64", "media_type": PDF_TYPE, "data": b64}})
        hint = "" if language in ("", "auto") else f"The reporter chose the language: {language}.\n"
        content.append(
            {"type": "text", "text": f"Site: {site}\n{hint}Report words:\n{text or '(no words, photo only)'}"}
        )
        try:
            resp = await self.client.beta.messages.parse(
                model=TRIAGE_MODEL,
                max_tokens=4000,
                system=TRIAGE_SYSTEM,
                messages=[{"role": "user", "content": content}],
                output_format=AiTriage,
                output_config={"effort": "low"},
                betas=[FALLBACK_BETA],
                fallbacks="default",
            )
        except anthropic.APIStatusError as e:
            log.warning("triage call failed: %s %s", e.status_code, e.message)
            raise NotAvailable(str(e)) from e
        except anthropic.APIConnectionError as e:
            log.warning("triage connection failed: %s", e)
            raise NotAvailable(str(e)) from e
        if resp.stop_reason == "refusal":
            log.warning("triage refused: %s", getattr(resp.stop_details, "category", None))
            raise NotAvailable("refused")
        if resp.stop_reason == "max_tokens" or resp.parsed_output is None:
            raise ValueError("triage output incomplete")
        r = resp.parsed_output
        data = r.model_dump(exclude={"form_fields"})
        data["form"] = {"fields": fields_to_dict(r.form_fields)}
        return data

    async def write(self, *, system: str, prompt: str, max_tokens: int = 400) -> str:
        try:
            resp = await self.client.messages.create(
                model=WRITE_MODEL,
                max_tokens=max_tokens,
                system=system,
                messages=[{"role": "user", "content": prompt}],
                output_config={"effort": "low"},
            )
        except (anthropic.APIStatusError, anthropic.APIConnectionError) as e:
            log.warning("write call failed: %s", e)
            raise NotAvailable(str(e)) from e
        if resp.stop_reason == "refusal":
            raise NotAvailable("refused")
        return "".join(b.text for b in resp.content if b.type == "text").strip()

    async def structured(
        self, *, system: str, prompt: str, schema: type[BaseModel], max_tokens: int = 1500
    ) -> BaseModel:
        """Short structured answer on the cheap model (diagnosis words, copilot plan and answer)."""
        try:
            resp = await self.client.beta.messages.parse(
                model=WRITE_MODEL,
                max_tokens=max_tokens,
                system=system,
                messages=[{"role": "user", "content": prompt}],
                output_format=schema,
                output_config={"effort": "low"},
            )
        except (anthropic.APIStatusError, anthropic.APIConnectionError) as e:
            log.warning("structured call failed: %s", e)
            raise NotAvailable(str(e)) from e
        if resp.stop_reason == "refusal":
            raise NotAvailable("refused")
        if resp.stop_reason == "max_tokens" or resp.parsed_output is None:
            raise NotAvailable("incomplete")
        return resp.parsed_output
