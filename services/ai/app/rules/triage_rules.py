"""Rule-based triage: works with no AI key and no internet (spec 2.2, 4.5)."""

import re

from app.rules import keywords as kw
from app.rules.templates import LANG_NAMES, LANG_NAMES_AR, PARTS, PRIORITY_WHY, TITLES
from app.schemas import TEMPLATE_FOR, PredictedPart, TriageForm, TriageResult

ID_RE = re.compile(r"\b[A-Z]{1,3}-?\d{1,3}\b")
RATING_RE = re.compile(r"(\d{1,3})\s*(?:a|amp|amps|ampere|ایمپیئر|امپیئر|أمبير|امبير|एम्पियर)(?![\w])", re.IGNORECASE)


def has(text: str, word: str) -> bool:
    """Latin words match on word boundaries ("ac" must not match "place"); other scripts as substrings."""
    if word.isascii():
        return re.search(rf"(?<![a-z0-9]){re.escape(word)}(?![a-z0-9])", text) is not None
    return word in text


def any_of(text: str, words: list[str]) -> list[str]:
    return [w for w in words if has(text, w)]


def detect_language(text: str) -> str:
    if re.search(r"[ऀ-ॿ]", text):
        return "hi"
    if re.search(r"[ঀ-৿]", text):
        return "bn"
    if re.search(r"[؀-ۿ]", text):
        return "ur" if re.search(r"[ٹڈڑںےھیکگہپچ]", text) else "ar"
    low = text.lower()
    if len(any_of(low, ["ang", "sa", "ng", "may", "po", "hindi", "tumutulo", "sira", "walang", "tubig"])) >= 2:
        return "tl"
    return "en"


def _sub_kind(trade: str, t: str) -> str | None:
    if trade == "ELECTRICAL":
        if any_of(t, ["breaker", "mcb", "قاطع", "بريكر", "بریکر", "ब्रेकर", "ব্রেকার"]):
            return "breaker"
        if any_of(t, ["light", "lamp", "لمبة", "إضاءة", "نور", "ilaw", "लाइट", "বাতি"]):
            return "light"
        if any_of(t, ["socket", "plug", "فيش", "saksakan"]):
            return "socket"
        if any_of(t, ["spark", "sparks", "شرارة", "شرر"]):
            return "spark"
        if any_of(t, ["no power", "outage", "انقطاع", "walang kuryente"]):
            return "power"
    if trade == "HVAC":
        if any_of(t, kw.WATER_WORDS):
            return "leak"
        if any_of(t, ["not cooling", "hot", "warm", "ما يبرد", "حار", "hindi lumalamig", "mainit"]):
            return "cooling"
    if trade == "PLUMBING":
        if any_of(t, ["burst", "انفجار", "flood", "flooding", "غرق", "تغرق"]):
            return "burst"
        if any_of(t, ["tap", "faucet", "حنفية", "gripo"]):
            return "tap"
        if any_of(t, ["toilet", "flush", "سيفون", "inidoro"]):
            return "toilet"
        if any_of(t, ["clogged", "blocked", "مسدود", "barado"]):
            return "clog"
        if any_of(t, ["leak", "تسريب", "تسرب", "tagas", "لیک", "लीक"]):
            return "leak"
    if trade == "GENERAL":
        if any_of(t, kw.LIFT_WORDS):
            return "lift"
        if any_of(t, ["door", "lock", "handle", "باب", "قفل", "مقبض", "pinto", "susi"]):
            return "door"
        if any_of(t, ["ceiling", "tile", "سقف", "بلاط"]):
            return "ceiling"
    return None


def _form(trade: str, t: str, ids: list[str], critical: list[str], sub: str | None) -> dict:
    if trade == "ELECTRICAL":
        fire = any_of(
            t,
            [
                "fire",
                "smoke",
                "smoking",
                "burnt",
                "burning",
                "دخان",
                "حريق",
                "محترق",
                "دھواں",
                "آگ",
                "جل",
                "धुआं",
                "usok",
                "ধোঁয়া",
            ],
        )
        live = any_of(t, ["exposed", "live wire", "شرارة", "spark", "sparks"])
        fault = {"breaker": "breaker trip", "light": "lighting", "power": "power outage", "spark": "short circuit"}.get(
            sub or "", "wiring damage"
        )
        return {
            "panel_id": ids[0] if ids else "",
            "fault_type": fault,
            "safety_hazard": "high fire risk" if fire else ("exposed live wire" if live else "safe to inspect"),
            "power_shutdown_needed": bool(fire or live),
            "ppe": ["insulated gloves", "face shield", "arc-rated clothing"]
            if (fire or live)
            else ["insulated gloves"],
        }
    if trade == "HVAC":
        server = bool(any_of(t, kw.SERVER_WORDS))
        return {
            "unit_type": "central chiller"
            if has(t, "chiller")
            else ("thermostat" if has(t, "thermostat") else "split AC"),
            "fault": "water leakage"
            if sub == "leak"
            else ("not cooling" if sub == "cooling" else "compressor noise" if has(t, "noise") else "airflow blocked"),
            "refrigerant_leak_suspected": bool(any_of(t, ["gas", "freon", "فريون", "refrigerant", "ice", "ثلج"])),
            "impact": "server room critical"
            if server
            else ("office comfort" if any_of(t, ["office", "مكتب"]) else "corridor"),
            "unit_id": ids[0] if ids else "",
        }
    if trade == "PLUMBING":
        main = bool(any_of(t, kw.SHUTOFF_WORDS))
        damage = "active flooding" if sub == "burst" else ("clogged" if sub == "clog" else "slow drip")
        return {
            "fixture": "main supply"
            if main
            else {"tap": "sanitary fixture", "toilet": "sanitary fixture", "clog": "drainage"}.get(
                sub or "", "valve leak"
            ),
            "water_damage": damage,
            "main_valve_shutoff": main and sub == "burst",
            "location_detail": ids[0] if ids else "",
        }
    return {
        "issue": {"lift": "lift", "door": "doors and locks", "ceiling": "civil"}.get(sub or "", "other"),
        "location_detail": ids[0] if ids else "",
        "safety_concern": bool(critical),
        "access_restricted": bool(
            any_of(t, kw.LIFT_WORDS) and any_of(t, ["trapped", "stuck", "محبوس", "عالق", "naipit"])
        ),
    }


def triage_by_rules(text: str, language: str = "auto", site: str = "") -> TriageResult:
    raw = text.strip()
    t = raw.lower()
    lang = detect_language(raw) if language in ("", "auto") else language
    signals = 0

    scores = {trade: len(any_of(t, words)) for trade, words in kw.TRADE_WORDS.items()}
    ac = any_of(t, kw.AC_WORDS)
    water = any_of(t, kw.WATER_WORDS)
    if ac and water:  # spec 4.5: water dripping from an AC unit is HVAC, not plumbing
        scores["HVAC"] += 3
        signals += 1
    if any_of(t, kw.LIFT_WORDS):
        scores["GENERAL"] += 3
    trade = max(scores, key=lambda k: scores[k]) if max(scores.values()) > 0 else "GENERAL"
    if scores[trade] > 0:
        signals += 1

    critical = any_of(t, kw.CRITICAL_WORDS)
    high = any_of(t, kw.HIGH_WORDS)
    low = any_of(t, kw.LOW_WORDS)
    server = any_of(t, kw.SERVER_WORDS)
    if critical or (trade == "HVAC" and server):
        priority, signal = "CRITICAL", (critical or server)[0]
    elif high:
        priority, signal = "HIGH", high[0]
    elif low and not high:
        priority, signal = "LOW", low[0]
    else:
        priority, signal = "MEDIUM", ""
    if priority in ("CRITICAL", "HIGH"):
        signals += 1

    ids = ID_RE.findall(raw)
    rating_m = RATING_RE.search(raw)
    rating = f"{rating_m.group(1)}A" if rating_m else ""
    if ids:
        signals += 1
    if rating:
        signals += 1

    sub = _sub_kind(trade, t)
    if sub:
        signals += 1
    where = f" in {ids[0]}" if ids else ""
    where_ar = f" في {ids[0]}" if ids else ""
    title_en, title_ar = TITLES.get((trade, sub)) or TITLES[(trade, None)]
    if "{rating}" in title_en and not rating:
        title_en, title_ar = TITLES[(trade, None)]
    title_en = title_en.format(rating=rating, where=where).strip()
    title_ar = title_ar.format(rating_ar=f"{rating_m.group(1)} أمبير" if rating_m else "", where_ar=where_ar).strip()

    parts: list[PredictedPart] = []
    for search, qty, reason in PARTS.get((trade, sub)) or PARTS[(trade, None)]:
        if "{rating}" in search:
            if not rating:
                search = "circuit breaker"
            else:
                search = search.format(rating=rating)
        parts.append(PredictedPart(search=search, category=trade, quantity=qty, reason=reason))

    lang_en = LANG_NAMES.get(lang, lang)
    lang_ar = LANG_NAMES_AR.get(lang, lang)
    site_en = f" at {site}" if site else ""
    description_en = (
        f"{title_en}{site_en}. Reported in {lang_en}. Original words: “{raw}”"
        if raw
        else f"{title_en}{site_en}. Reported with a photo only."
    )
    description_ar = (
        f"{title_ar}. البلاغ باللغة {lang_ar}. النص الأصلي: «{raw}»" if raw else f"{title_ar}. البلاغ بصورة فقط."
    )

    return TriageResult(
        language=lang,
        titleEn=title_en,
        titleAr=title_ar,
        descriptionEn=description_en,
        descriptionAr=description_ar,
        category=trade,
        priority=priority,
        confidence=round(min(0.7, 0.45 + 0.1 * signals), 2),
        form=TriageForm(template=TEMPLATE_FOR[trade], fields=_form(trade, t, ids, critical, sub)),
        parts=parts,
        source="rules",
        reason=PRIORITY_WHY[priority].format(signal=f"the report mentions “{signal}”" if signal else ""),
    )
