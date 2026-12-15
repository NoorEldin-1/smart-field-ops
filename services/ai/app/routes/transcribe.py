from fastapi import APIRouter, File, Form, UploadFile

from app.providers.base import NotAvailable, get_speech

router = APIRouter()


@router.post("/transcribe")
async def transcribe(audio: UploadFile = File(...), language: str = Form("auto")) -> dict:
    data = await audio.read()
    try:
        return await get_speech().transcribe(audio=data, filename=audio.filename or "note.webm", language=language)
    except NotAvailable:
        # No speech key: the UI asks for a typed note instead.
        return {"text": "", "language": language, "source": "off"}
