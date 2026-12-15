"""Fixed wording for rule-based results (English and Arabic)."""

LANG_NAMES = {"ar": "Arabic", "en": "English", "ur": "Urdu", "hi": "Hindi", "tl": "Tagalog", "bn": "Bengali"}
LANG_NAMES_AR = {
    "ar": "العربية",
    "en": "الإنجليزية",
    "ur": "الأردية",
    "hi": "الهندية",
    "tl": "التاغالوغية",
    "bn": "البنغالية",
}

TITLES = {
    ("ELECTRICAL", "breaker"): ("Burnt {rating} breaker{where}", "قاطع {rating_ar} محترق{where_ar}"),
    ("ELECTRICAL", "spark"): ("Electrical fault with sparks{where}", "عطل كهربائي مع شرر{where_ar}"),
    ("ELECTRICAL", "power"): ("Power outage{where}", "انقطاع الكهرباء{where_ar}"),
    ("ELECTRICAL", "light"): ("Lighting fault{where}", "عطل في الإضاءة{where_ar}"),
    ("ELECTRICAL", None): ("Electrical fault{where}", "عطل كهربائي{where_ar}"),
    ("HVAC", "leak"): ("AC unit leaking water{where}", "تسريب مياه من وحدة التكييف{where_ar}"),
    ("HVAC", "cooling"): ("AC not cooling{where}", "التكييف لا يبرّد{where_ar}"),
    ("HVAC", None): ("HVAC fault{where}", "عطل في التكييف{where_ar}"),
    ("PLUMBING", "burst"): ("Burst water pipe{where}", "انفجار ماسورة مياه{where_ar}"),
    ("PLUMBING", "leak"): ("Water leak{where}", "تسريب مياه{where_ar}"),
    ("PLUMBING", "clog"): ("Blocked drain{where}", "انسداد في التصريف{where_ar}"),
    ("PLUMBING", None): ("Plumbing fault{where}", "عطل في السباكة{where_ar}"),
    ("GENERAL", "lift"): ("Lift fault{where}", "عطل في المصعد{where_ar}"),
    ("GENERAL", "door"): ("Door or lock fault{where}", "عطل في باب أو قفل{where_ar}"),
    ("GENERAL", None): ("General maintenance request{where}", "طلب صيانة عامة{where_ar}"),
}

PRIORITY_WHY = {
    "CRITICAL": "Critical: {signal}.",
    "HIGH": "High: {signal}.",
    "MEDIUM": "Medium: one fixture or unit affected.",
    "LOW": "Low: cosmetic.",
}

# Trade -> parts proposed by the rules (search phrases matched against the catalogue by the API).
PARTS = {
    ("ELECTRICAL", "breaker"): [
        ("{rating} circuit breaker", 1, "Replace the burnt breaker"),
        ("cable lug 16mm", 4, "Terminals heat-damaged"),
    ],
    ("ELECTRICAL", "light"): [("LED panel light 60x60", 1, "Replace the failed light")],
    ("ELECTRICAL", "socket"): [("wall socket 13A", 1, "Replace the damaged socket")],
    ("ELECTRICAL", None): [("PVC insulation tape", 1, "Make safe and insulate")],
    ("HVAC", "leak"): [
        ("condensate pump", 1, "Condensate not draining"),
        ("drain hose 20mm", 2, "Replace the drain line"),
    ],
    ("HVAC", "cooling"): [
        ("run capacitor 45uF", 1, "Common cause of no cooling"),
        ("refrigerant R410A", 2, "Top up if low"),
    ],
    ("HVAC", None): [("air filter G4", 1, "Routine check")],
    ("PLUMBING", "burst"): [
        ("pipe repair clamp 50mm", 2, "Seal the burst section"),
        ("thread seal tape PTFE", 2, "Joints"),
    ],
    ("PLUMBING", "leak"): [("rubber gasket set", 1, "Reseal the joint"), ("thread seal tape PTFE", 1, "Joints")],
    ("PLUMBING", "tap"): [("basin mixer tap", 1, "Replace the tap")],
    ("PLUMBING", "toilet"): [("WC flush valve kit", 1, "Replace the flush valve")],
    ("PLUMBING", None): [("rubber gasket set", 1, "Reseal")],
    ("GENERAL", "door"): [("mortise door lock", 1, "Replace the lock or handle")],
    ("GENERAL", "ceiling"): [("ceiling tile 60x60", 2, "Replace damaged tiles")],
    ("GENERAL", None): [],
}
