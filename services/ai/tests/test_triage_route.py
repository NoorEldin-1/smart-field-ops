import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.providers import base


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("AI_MODE", "rules")
    return TestClient(app)


def test_rules_route_when_provider_is_off(client):
    r = client.post(
        "/triage",
        data={
            "text": "DB-04 میں 32 ایمپیئر کا بریکر جل گیا ہے، دھواں",
            "language": "ur",
            "site": "Dammam Admin Tower B",
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == "rules"
    assert body["category"] == "ELECTRICAL" and body["priority"] == "CRITICAL"


def test_health_reports_rules(client):
    assert client.get("/health").json() == {"ai": "rules", "speech": "off"}


def test_transcribe_without_key_asks_for_text(client):
    r = client.post("/transcribe", files={"audio": ("a.webm", b"x", "audio/webm")}, data={"language": "ur"})
    assert r.json() == {"text": "", "language": "ur", "source": "off"}


def test_invalid_model_output_is_retried_then_rules(monkeypatch):
    calls = {"n": 0}

    class Bad:
        name = "ai"

        async def triage(self, **_):
            calls["n"] += 1
            return {"category": "NOT_A_TRADE"}

    monkeypatch.setattr(base, "get_provider", lambda: Bad())
    monkeypatch.setattr("app.routes.triage.get_provider", lambda: Bad())
    r = TestClient(app).post("/triage", data={"text": "door handle loose"})
    assert calls["n"] == 2
    assert r.json()["source"] == "rules"


def test_valid_model_output_is_marked_ai_and_template_follows_category(monkeypatch):
    class Good:
        name = "ai"

        async def triage(self, **_):
            return {
                "language": "tl",
                "titleEn": "AC leaking in server room",
                "titleAr": "تسريب من المكيف في غرفة الخوادم",
                "descriptionEn": "d",
                "descriptionAr": "و",
                "category": "HVAC",
                "priority": "CRITICAL",
                "confidence": 0.9,
                "form": {"fields": {"impact": "server room critical"}},
                "parts": [{"search": "condensate pump", "category": "HVAC", "quantity": 1, "reason": "r"}],
                "reason": "server room",
            }

    monkeypatch.setattr("app.routes.triage.get_provider", lambda: Good())
    body = TestClient(app).post("/triage", data={"text": "x"}).json()
    assert body["source"] == "ai" and body["form"]["template"] == "FORM_HVAC_V1"


def test_briefing_without_key_is_rules(client):
    assert client.post("/briefing", json={"criticalOpen": 1}).json()["source"] == "rules"
