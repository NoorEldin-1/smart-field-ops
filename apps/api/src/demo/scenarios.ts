import type { Autonomy } from "@sfo/shared";

/** The six demo scenarios of the spec (§4.12). Each one leaves the screen to open next. */
export type Scenario =
  | { id: string; nameEn: string; nameAr: string; kind: "report"; site: string; area: string; name: string; language: string; text: string }
  | { id: string; nameEn: string; nameAr: string; kind: "story"; stories: string[]; autonomy?: Autonomy; open: string };

export const SCENARIOS: Scenario[] = [
  {
    id: "urdu-breaker",
    nameEn: "Urdu voice: burnt breaker",
    nameAr: "بلاغ بالأردية: قاطع محترق",
    kind: "report",
    site: "DAT",
    area: "Floor 4 · DB-04",
    name: "Muhammad Asif",
    language: "ur",
    text: "ڈسٹری بیوشن بورڈ DB-04 میں 32 ایمپیئر کا بریکر جل گیا ہے، دھواں نکل رہا ہے اور جلنے کی بو آ رہی ہے۔ فوراً کسی کو بھیجیں۔",
  },
  {
    id: "tagalog-ac",
    nameEn: "Tagalog: server-room AC leaking",
    nameAr: "بلاغ بالتاغالوغية: تكييف غرفة الخوادم يسرّب",
    kind: "report",
    site: "KDC",
    area: "Server Room 3F",
    name: "Ramon Dela Cruz",
    language: "tl",
    text: "Yung split AC sa server room 3F hindi lumalamig at tumutulo ang tubig sa sahig. Mainit na sa loob, pakiusap paki-check agad.",
  },
  {
    id: "arabic-pipe",
    nameEn: "Arabic: burst main pipe",
    nameAr: "بلاغ بالعربية: انفجار الماسورة الرئيسية",
    kind: "report",
    site: "RHQ",
    area: "Pump Room B1",
    name: "عبدالله القحطاني",
    language: "ar",
    text: "انفجار في ماسورة المياه الرئيسية في غرفة المضخات B1، المياه تغمر الأرضية بسرعة. نحتاج إغلاق المحبس الرئيسي فورًا.",
  },
  {
    id: "bearing-assisted",
    nameEn: "Bearing wear, assisted",
    nameAr: "تآكل المحامل، بمساعدة",
    kind: "story",
    stories: ["bearing"],
    autonomy: "ASSISTED",
    open: "/alerts",
  },
  {
    id: "drain-autopilot",
    nameEn: "Blocked drain, autopilot",
    nameAr: "انسداد التصريف، تلقائي",
    kind: "story",
    stories: ["drain"],
    autonomy: "AUTOPILOT",
    open: "/alerts",
  },
  {
    id: "night-waste",
    nameEn: "Night waste: leak and lights left on",
    nameAr: "الهدر الليلي: تسرب وأحمال تُركت تعمل",
    kind: "story",
    stories: ["leak", "offhours"],
    open: "/assets",
  },
];
