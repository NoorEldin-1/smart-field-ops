import logging
import os

import openai

from app.providers.base import NotAvailable

log = logging.getLogger("ai.whisper")
WHISPER_LANG = {"ar": "ar", "en": "en", "ur": "ur", "hi": "hi", "tl": "tl", "bn": "bn"}


class WhisperProvider:
    name = "live"

    def __init__(self) -> None:
        self.client = openai.AsyncOpenAI(timeout=40.0, max_retries=1)
        self.model = os.getenv("AI_SPEECH_MODEL", "whisper-1")

    async def transcribe(self, *, audio: bytes, filename: str, language: str) -> dict:
        try:
            kwargs: dict = {"model": self.model, "file": (filename, audio)}
            if language in WHISPER_LANG:
                kwargs["language"] = WHISPER_LANG[language]
            r = await self.client.audio.transcriptions.create(**kwargs)
        except openai.OpenAIError as e:
            log.warning("transcription failed: %s", e)
            raise NotAvailable(str(e)) from e
        return {"text": r.text, "language": language, "source": "ai"}
