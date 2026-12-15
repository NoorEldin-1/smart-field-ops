import asyncio
from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.main import app
from app.media import MAX_IMAGES, Media, limit_images
from app.providers import base
from app.providers.claude import AiTriage, FormField
from app.providers.null import NullProvider
from app.providers.openai_text import OpenAIProvider

PNG = b"\x89PNG\r\n\x1a\nfake"
PDF = b"%PDF-1.4 fake"


def test_openai_key_alone_turns_the_ai_on(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test")
    monkeypatch.setenv("AI_MODE", "auto")
    assert isinstance(base.get_provider(), OpenAIProvider)
    monkeypatch.setenv("AI_MODE", "rules")
    assert isinstance(base.get_provider(), NullProvider)


def test_no_key_stays_on_rules(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.setenv("AI_MODE", "auto")
    assert isinstance(base.get_provider(), NullProvider)


def test_photos_are_capped_to_keep_calls_cheap():
    media = [Media(PNG, "image/png", f"p{i}") for i in range(MAX_IMAGES + 3)] + [Media(PDF, "application/pdf", "d")]
    out = limit_images(media)
    assert sum(m.type == "image/png" for m in out) == MAX_IMAGES
    assert out[-1].type == "application/pdf"


def test_openai_triage_sends_every_picture_and_pdf(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test")
    sent = {}
    parsed = AiTriage(
        language="en",
        titleEn="t",
        titleAr="ع",
        descriptionEn="d",
        descriptionAr="و",
        category="ELECTRICAL",
        priority="HIGH",
        confidence=0.8,
        form_fields=[FormField(name="power_shutdown_needed", value="true")],
        parts=[],
        reason="r",
    )

    async def parse(**kw):
        sent.update(kw)
        msg = SimpleNamespace(parsed=parsed, refusal=None)
        return SimpleNamespace(choices=[SimpleNamespace(message=msg, finish_reason="stop")])

    p = OpenAIProvider()
    p.client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(parse=parse)))
    media = [Media(PNG, "image/png", "a.png"), Media(PDF, "application/pdf", "spec.pdf")]
    out = asyncio.run(p.triage(text="panel smoking", language="en", media=media, site="DAT"))
    kinds = [c["type"] for c in sent["messages"][1]["content"]]
    assert kinds == ["text", "image_url", "file"]
    assert sent["model"].startswith("gpt-") and sent["reasoning_effort"] == "low"
    assert out["form"]["fields"]["power_shutdown_needed"] is True


def test_route_passes_extra_files_to_the_model(monkeypatch):
    seen = {}

    class Spy:
        name = "ai"

        async def triage(self, *, text, language, media, site):
            seen["types"] = [m.type for m in media]
            raise base.NotAvailable("stop here")

    monkeypatch.setattr("app.routes.triage.get_provider", lambda: Spy())
    r = TestClient(app).post(
        "/triage",
        data={"text": "leak"},
        files=[
            ("photo", ("a.png", PNG, "image/png")),
            ("extras", ("b.png", PNG, "image/png")),
            ("extras", ("c.pdf", PDF, "application/pdf")),
        ],
    )
    assert r.status_code == 200
    assert seen["types"] == ["image/png", "image/png", "application/pdf"]


def test_arabic_briefing_asks_for_arabic_names_and_no_field_names(monkeypatch):
    seen = {}

    class Spy:
        name = "ai"

        async def write(self, *, system, prompt, max_tokens=400):
            seen["system"] = system
            return "ابدأ بالبلاغ TKT-2026-001."

    monkeypatch.setattr("app.routes.briefing.get_provider", lambda: Spy())
    r = TestClient(app).post("/briefing", json={"language": "ar", "criticalOpen": 1})
    assert r.json()["source"] == "ai"
    assert "nameAr" in seen["system"] and "Arabic" in seen["system"] and "JSON key" in seen["system"]


def test_rules_planner_understands_arabic_move():
    from app.rules.planner import plan

    calls = plan("انقل TKT-2026-003 لخالد العتيبي", ["ticket", "reassign_ticket"])
    assert calls == [{"name": "reassign_ticket", "args": {"code": "TKT-2026-003", "technician": "خالد"}}]
    assert plan("عادي TKT-2026-003", ["ticket", "reassign_ticket"])[0]["name"] == "ticket"


def test_copilot_keeps_an_action_the_model_missed(monkeypatch):
    from app.routes.copilot import AiPlan, Call

    class LookOnly:
        name = "ai"

        async def structured(self, **_):
            return AiPlan(calls=[Call(name="ticket", args={"code": "TKT-2026-003"})])

    monkeypatch.setattr("app.routes.copilot.get_provider", lambda: LookOnly())
    tools = [{"name": "ticket", "args": ["code"]}, {"name": "reassign_ticket", "args": ["code", "technician"]}]
    body = TestClient(app).post("/copilot", json={"message": "انقل TKT-2026-003 لخالد", "tools": tools}).json()
    assert body["calls"][0]["name"] == "reassign_ticket"


def test_copilot_adds_read_tools_the_model_skipped(monkeypatch):
    from app.routes.copilot import AiPlan, Call

    class Narrow:
        name = "ai"

        async def structured(self, **_):
            return AiPlan(calls=[Call(name="technician_load", args={})])

    monkeypatch.setattr("app.routes.copilot.get_provider", lambda: Narrow())
    tools = [{"name": n, "args": []} for n in ("technician_load", "list_tickets", "sla_risk")]
    body = TestClient(app).post("/copilot", json={"message": "إيه أكتر بلاغ خطير دلوقتي؟", "tools": tools}).json()
    names = [c["name"] for c in body["calls"]]
    assert names[0] == "technician_load" and "list_tickets" in names
