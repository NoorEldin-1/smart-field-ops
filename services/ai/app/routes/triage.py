import logging
import time

from fastapi import APIRouter, File, Form, UploadFile
from pydantic import ValidationError

from app.media import IMAGE_TYPES, PDF_TYPE, Media, limit_images, video_parts
from app.providers.base import NotAvailable, get_provider, get_speech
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


async def collect_media(photo: UploadFile | None, extras: list[UploadFile], language: str) -> tuple[list[Media], str]:
    """Every attachment the model can use, plus words spoken in videos."""
    media: list[Media] = []
    spoken: list[str] = []
    for f in [photo, *extras]:
        if not f:
            continue
        data = await f.read()
        kind = (f.content_type or "").split(";")[0].strip().lower()
        name = f.filename or "file"
        if kind in IMAGE_TYPES or kind == PDF_TYPE:
            media.append(Media(data, kind, name))
        elif kind.startswith("video/"):
            frames, audio = await video_parts(data, name)
            media.extend(frames)
            if audio:
                try:
                    tr = await get_speech().transcribe(audio=audio, filename="video.mp3", language=language)
                    if (tr.get("text") or "").strip():
                        spoken.append(tr["text"].strip())
                except NotAvailable:
                    pass
    return limit_images(media), "\n".join(spoken)


@router.post("/triage", response_model=TriageResult)
async def triage(
    text: str = Form(""),
    language: str = Form("auto"),
    site: str = Form(""),
    photo: UploadFile | None = File(None),
    extras: list[UploadFile] = File(default=[]),
) -> TriageResult:
    t0 = time.perf_counter()
    provider = get_provider()
    media: list[Media] = []
    if provider.name == "ai":
        media, spoken = await collect_media(photo, extras, language)
        if spoken:
            text = f"{text}\n(Spoken in the attached video:) {spoken}".strip()
    for attempt in (1, 2):  # invalid output is retried once
        try:
            data = await provider.triage(text=text, language=language, media=media, site=site)
            result = to_result(data)
            log.info("triage by model in %.0f ms (%d attachments)", (time.perf_counter() - t0) * 1000, len(media))
            return result
        except NotAvailable:
            break
        except (ValidationError, ValueError, KeyError, TypeError) as e:
            log.warning("triage output invalid (attempt %d): %s", attempt, e)
    result = triage_by_rules(text, language, site)
    log.info("triage by rules in %.0f ms", (time.perf_counter() - t0) * 1000)
    return result
