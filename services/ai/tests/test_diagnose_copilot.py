import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routes import copilot, diagnose
from app.rules.planner import plan

TOOLS = [
    "list_tickets",
    "sla_risk",
    "ticket",
    "stock",
    "technician_load",
    "asset_health",
    "alert_evidence",
    "night_waste",
    "reassign_ticket",
    "draft_purchase",
]
BODY = {
    "asset": {"tag": "KDC-CH-01", "nameEn": "Chiller 1", "nameAr": "المبرد 1"},
    "findings": [{"titleEn": "Vibration above limit", "pattern": "bearing_wear"}],
    "patterns": ["bearing_wear"],
    "facts": {"vibration": 7.4, "limit": 7.1},
}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("AI_MODE", "rules")
    return TestClient(app)


class Fake:
    name = "ai"

    def __init__(self, out):
        self.out = out

    async def structured(self, **_):
        return self.out

    async def write(self, **_):
        return self.out


def good(**over):
    d = {
        "summaryEn": "Vibration is 7.4 against a limit of 7.1.",
        "summaryAr": "الاهتزاز 7.4 والحد 7.1.",
        "causes": ["bearing_wear"],
        "stepsEn": ["Check the bearings."],
        "stepsAr": ["افحص المحامل."],
        "safetyEn": "Lock out first.",
        "safetyAr": "اعزل الجهاز أولا.",
    }
    return diagnose.AiDiagnosis(**{**d, **over})


def test_rules_diagnosis_is_bilingual(client):
    d = client.post("/diagnose", json=BODY).json()
    assert d["source"] == "rules" and d["causes"] == ["bearing_wear"]
    assert d["summaryAr"] and len(d["stepsEn"]) <= 5 and len(d["stepsEn"]) == len(d["stepsAr"])


@pytest.mark.parametrize(
    ("out", "source"),
    [
        (good(), "ai"),
        (good(causes=["low_refrigerant"]), "rules"),
        (good(summaryEn="Replace within 48 hours."), "rules"),
        (good(safetyEn="Ask Claude."), "rules"),
    ],
)
def test_ai_diagnosis_is_checked(client, monkeypatch, out, source):
    monkeypatch.setattr(diagnose, "get_provider", lambda: Fake(out))
    assert client.post("/diagnose", json=BODY).json()["source"] == source


def test_planner_maps_the_demo_question():
    calls = plan("What is at risk and why did Chiller 1 get worse?", TOOLS)
    names = [c["name"] for c in calls]
    assert "sla_risk" in names and "asset_health" in names


def test_planner_arabic_and_ticket():
    assert [c["name"] for c in plan("كم المخزون من القطع؟", TOOLS)] == ["stock"]
    assert plan("reassign TKT-2026-042 to Omar", TOOLS)[0] == {
        "name": "reassign_ticket",
        "args": {"code": "TKT-2026-042", "technician": "Omar"},
    }


@pytest.mark.parametrize(
    "message,args",
    [
        ("Move TKT-2026-012 to Yusuf Rahman", {"code": "TKT-2026-012", "technician": "Yusuf"}),
        ("give TKT-2026-012 to Arjun", {"code": "TKT-2026-012", "technician": "Arjun"}),
        ("Reassign TKT-2026-012", {"code": "TKT-2026-012"}),
        ("حوّل TKT-2026-012 إلى يوسف", {"code": "TKT-2026-012", "technician": "يوسف"}),
    ],
)
def test_planner_reassign_words(message, args):
    assert {"name": "reassign_ticket", "args": args} in plan(message, TOOLS)


def test_planner_has_no_control_characters():
    # A "\b" once landed in the file as a real backspace and silently broke "move" and "give".
    import app.rules.planner as planner

    assert "\x08" not in open(planner.__file__, encoding="utf8").read()


def test_copilot_rules_route(client):
    r = client.post("/copilot", json={"message": "night waste?", "tools": [{"name": t} for t in TOOLS]}).json()
    assert r["source"] == "rules" and r["calls"][0]["name"] == "night_waste"
    assert client.post("/copilot/answer", json={"message": "x", "results": []}).json() == {
        "text": "",
        "source": "rules",
    }


def test_copilot_rejects_invented_ids(client, monkeypatch):
    out = copilot.AiPlan(calls=[copilot.Call(name="ticket", args={"code": "TKT-2026-999"})])
    monkeypatch.setattr(copilot, "get_provider", lambda: Fake(out))
    r = client.post("/copilot", json={"message": "open tickets", "tools": [{"name": t} for t in TOOLS]}).json()
    assert r["source"] == "rules"


def test_answer_rejects_foreign_numbers(client, monkeypatch):
    monkeypatch.setattr(copilot, "get_provider", lambda: Fake("3 tickets are late, fixed in 9 days."))
    r = client.post("/copilot/answer", json={"message": "late?", "results": [{"late": 3}]}).json()
    assert r["source"] == "rules"
    monkeypatch.setattr(copilot, "get_provider", lambda: Fake("3 tickets are late."))
    assert client.post("/copilot/answer", json={"message": "late?", "results": [{"late": 3}]}).json()["source"] == "ai"
