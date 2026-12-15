import logging
import time

from fastapi import APIRouter, File, Form, UploadFile
from pydantic import ValidationError

from app.providers.base import NotAvailable, get_provider
from app.rules.triage_rules import triage_by_rules
from app.schemas import TEMPLATE_FOR, TriageResult

router = APIRouter()
log = logging.getLogger("ai.triage")


def to_result(data: dict) -> TriageResult:
    """Validate model output against the contract. The form template follows the category."""
    data = {**data, "source": "ai"}
    data["form"] = {
        "template": TEMPLATE_FOR.get(data.get("category", ""), "FORM_GENERAL_V1"),
        "fields": data.get("form", {}).get("fields", {}),
    }
    data["parts"] = (data.get("parts") or [])[:8]
    data["confidence"] = max(0.0, min(1.0, float(data.get("confidence", 0))))
    return TriageResult.model_validate(data)


@router.post("/triage", response_model=TriageResult)
async def triage(
    text: str = Form(""),
    language: str = Form("auto"),
    site: str = Form(""),
    photo: UploadFile | None = File(None),
) -> TriageResult:
    t0 = time.perf_counter()
    photo_bytes = await photo.read() if photo else None
    provider = get_provider()
    for attempt in (1, 2):  # invalid output is retried once
        try:
            data = await provider.triage(
                text=text,
                language=language,
                photo=photo_bytes,
                photo_type=photo.content_type if photo else None,
                site=site,
            )
            result = to_result(data)
            log.info("triage by model in %.0f ms", (time.perf_counter() - t0) * 1000)
            return result
        except NotAvailable:
            break
        except (ValidationError, ValueError, KeyError, TypeError) as e:
            log.warning("triage output invalid (attempt %d): %s", attempt, e)
    result = triage_by_rules(text, language, site)
    log.info("triage by rules in %.0f ms", (time.perf_counter() - t0) * 1000)
    return result
