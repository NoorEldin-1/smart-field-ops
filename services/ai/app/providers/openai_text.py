"""OpenAI provider for the text and vision parts. Server logs may name the provider; the screens never do.

Used when there is no Anthropic key but there is an OpenAI key. Same prompts and schemas as the
Claude provider, on the cheapest models that do the job, with low reasoning effort.
"""

import base64
import logging
import os

import openai
from pydantic import BaseModel

from app.media import IMAGE_TYPES, PDF_TYPE
from app.providers.base import NotAvailable
from app.providers.claude import TRIAGE_SYSTEM, AiTriage, fields_to_dict

log = logging.getLogger("ai.openai")

TRIAGE_MODEL = os.getenv("AI_OPENAI_TRIAGE_MODEL", "gpt-5.4-mini")
WRITE_MODEL = os.getenv("AI_OPENAI_WRITE_MODEL", "gpt-5.4-nano")
EFFORT = os.getenv("AI_OPENAI_EFFORT", "low")


class OpenAIProvider:
    name = "ai"

    def __init__(self) -> None:
        self.client = openai.AsyncOpenAI(timeout=40.0, max_retries=1)

    async def _parse(self, *, model: str, system: str, content, schema: type[BaseModel], max_tokens: int):
        try:
            resp = await self.client.chat.completions.parse(
                model=model,
                messages=[{"role": "system", "content": system}, {"role": "user", "content": content}],
                response_format=schema,
                max_completion_tokens=max_tokens,
                reasoning_effort=EFFORT,
            )
        except openai.OpenAIError as e:
            log.warning("structured call failed: %s", e)
            raise NotAvailable(str(e)) from e
        msg = resp.choices[0].message
        if msg.refusal:
            raise NotAvailable("refused")
        if resp.choices[0].finish_reason == "length" or msg.parsed is None:
            raise NotAvailable("incomplete")
        return msg.parsed

    async def triage(self, *, text: str, language: str, media: list, site: str) -> dict:
        hint = "" if language in ("", "auto") else f"The reporter chose the language: {language}.\n"
        content: list[dict] = [
            {"type": "text", "text": f"Site: {site}\n{hint}Report words:\n{text or '(no words, photo only)'}"}
        ]
        for m in media:
            url = f"data:{m.type};base64,{base64.b64encode(m.data).decode()}"
            if m.type in IMAGE_TYPES:
                content.append({"type": "image_url", "image_url": {"url": url, "detail": "low"}})
            elif m.type == PDF_TYPE:
                content.append({"type": "file", "file": {"filename": m.name, "file_data": url}})
        r = await self._parse(
            model=TRIAGE_MODEL, system=TRIAGE_SYSTEM, content=content, schema=AiTriage, max_tokens=6000
        )
        data = r.model_dump(exclude={"form_fields"})
        data["form"] = {"fields": fields_to_dict(r.form_fields)}
        return data

    async def write(self, *, system: str, prompt: str, max_tokens: int = 400) -> str:
        try:
            resp = await self.client.chat.completions.create(
                model=WRITE_MODEL,
                messages=[{"role": "system", "content": system}, {"role": "user", "content": prompt}],
                # Reasoning models spend part of the budget thinking, so leave room for the words.
                max_completion_tokens=max_tokens + 1500,
                reasoning_effort=EFFORT,
            )
        except openai.OpenAIError as e:
            log.warning("write call failed: %s", e)
            raise NotAvailable(str(e)) from e
        msg = resp.choices[0].message
        if msg.refusal or not (msg.content or "").strip():
            raise NotAvailable("empty")
        return msg.content.strip()

    async def structured(
        self, *, system: str, prompt: str, schema: type[BaseModel], max_tokens: int = 1500
    ) -> BaseModel:
        return await self._parse(
            model=WRITE_MODEL, system=system, content=prompt, schema=schema, max_tokens=max_tokens + 1500
        )
