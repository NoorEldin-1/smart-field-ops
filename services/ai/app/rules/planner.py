"""Keyword planner for Ask Field-Ops: turns a question into tool calls without a model."""

import re

TAG = re.compile(r"\b[A-Z]{3}-[A-Z]{2,4}-[A-Z0-9]{2,4}\b")
TICKET = re.compile(r"\bTKT-\d{4}-\d{3,}\b", re.IGNORECASE)
ASSET_WORDS = re.compile(
    r"(chiller|ahu|air handling|crac|pump|meter|leak rope|مبرد|مبرّد|تشيلر|وحدة مناولة|مضخة|عداد)\s*(\d+)?",
    re.IGNORECASE,
)

RULES: list[tuple[str, re.Pattern]] = [
    ("sla_risk", re.compile(r"risk|late|overdue|breach|sla|deadline|خطر\b|متأخر|تأخ|مهلة", re.IGNORECASE)),
    ("stock", re.compile(r"stock|part|spare|inventory|shelf|مخزون|قطع|قطعة|غيار", re.IGNORECASE)),
    ("technician_load", re.compile(r"technician|who is busy|workload|team|load|فني|فنيين|ضغط|مشغول", re.IGNORECASE)),
    ("night_waste", re.compile(r"waste|night|leak|wasted|energy|water bill|هدر|ليل|تسرب|فاقد", re.IGNORECASE)),
    ("alert_evidence", re.compile(r"alert|alarm|evidence|why .*alert|تنبيه|إنذار|دليل", re.IGNORECASE)),
    (
        "list_tickets",
        re.compile(r"open tickets|tickets|requests|بلاغ|طلبات|تذاكر|critical|urgent|حرج|خطير|عاجل", re.IGNORECASE),
    ),
    ("draft_purchase", re.compile(r"order more|purchase|buy|reorder|اطلب|شراء|اشتر", re.IGNORECASE)),
]
REASSIGN = re.compile(
    r"reassign|\bgive\b|\bmove\b|أعد إسناد|حوّل|\bحول\b|انقل|\bنقل\b|اسند|أسند|اعطي|أعطي", re.IGNORECASE
)
# "... to Yusuf" / "... إلى يوسف": the first word after it names the technician.
# Arabic also writes "to" as a prefix: "لخالد" / "لـ خالد".
TO_TECH = re.compile(r"(?:\bto\s+|إلى\s+|الى\s+|(?:^|\s)لـ?\s*)([^\s,.?!؟،]+)", re.IGNORECASE)
WORSE = re.compile(r"worse|health|condition|status of|how is|why did|ساء|حالة|صحة|تدهور", re.IGNORECASE)


def plan(message: str, tools: list[str]) -> list[dict]:
    message = message[:1000]
    calls: list[dict] = []

    def add(name: str, args: dict | None = None) -> None:
        if name in tools and not any(c["name"] == name and c["args"] == (args or {}) for c in calls):
            calls.append({"name": name, "args": args or {}})

    for name, rx in RULES:
        if rx.search(message):
            add(name)
    tags = TAG.findall(message.upper())
    words = ASSET_WORDS.search(message)
    if tags or words or WORSE.search(message):
        query = tags[0] if tags else (words.group(0).strip() if words else "")
        if query:
            add("asset_health", {"asset": query})
    for code in TICKET.findall(message):
        if REASSIGN.search(message):
            who = TO_TECH.search(message)
            args = {"code": code.upper()}
            if who:
                args["technician"] = who.group(1)
            add("reassign_ticket", args)
        else:
            add("ticket", {"code": code.upper()})
    if not calls:
        add("list_tickets")
    return calls[:4]
