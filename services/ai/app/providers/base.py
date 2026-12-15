import os
from typing import Protocol


class NotAvailable(Exception):
    """The provider has no key or is switched off; callers use the rules."""


class AiProvider(Protocol):
    name: str

    async def triage(self, *, text: str, language: str, media: list, site: str) -> dict: ...

    async def write(self, *, system: str, prompt: str, max_tokens: int = 400) -> str: ...

    async def structured(self, *, system: str, prompt: str, schema: type, max_tokens: int = 1500) -> object: ...


class SpeechProvider(Protocol):
    name: str

    async def transcribe(self, *, audio: bytes, filename: str, language: str) -> dict: ...


def ai_mode() -> str:
    return os.getenv("AI_MODE", "auto")


def get_provider() -> AiProvider:
    from app.providers.claude import ClaudeProvider
    from app.providers.null import NullProvider

    if ai_mode() == "rules":
        return NullProvider()
    if os.getenv("ANTHROPIC_API_KEY"):
        return ClaudeProvider()
    if os.getenv("OPENAI_API_KEY"):
        from app.providers.openai_text import OpenAIProvider

        return OpenAIProvider()
    return NullProvider()


def get_speech() -> SpeechProvider:
    from app.providers.null import NullSpeech
    from app.providers.whisper import WhisperProvider

    if os.getenv("OPENAI_API_KEY") and ai_mode() != "rules":
        return WhisperProvider()
    return NullSpeech()
