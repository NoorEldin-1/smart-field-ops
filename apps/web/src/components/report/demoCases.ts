/** Three demo reports. Photos are drawn as SVG and turned into PNG in the browser. */
export interface DemoCase {
  id: "ur" | "tl" | "ar";
  site: string;
  area: string;
  name: string;
  language: string;
  text: string;
  svg: string;
}

const W = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 190" width="900" height="570"';

const breaker = `<svg ${W}><rect width="300" height="190" fill="#B9BDB3"/><rect x="60" y="20" width="180" height="160" fill="#55595A"/><rect x="70" y="30" width="160" height="140" fill="#ECEBE6"/><rect x="78" y="36" width="44" height="12" fill="#F2C94C"/><text x="82" y="46" font-size="10" font-weight="700" font-family="sans-serif">DB-04</text>${[56, 96, 136]
  .map((y) => Array.from({ length: 8 }, (_, i) => `<rect x="${78 + i * 18}" y="${y}" width="13" height="28" fill="#fff" stroke="#999"/><rect x="${82 + i * 18}" y="${y + 6}" width="5" height="9" fill="#333"/>`).join(""))
  .join("")}<circle cx="155" cy="110" r="22" fill="#3a2a20" opacity=".85"/><circle cx="155" cy="110" r="9" fill="#F28C28" opacity=".9"/><circle cx="160" cy="104" r="3" fill="#FFD166"/></svg>`;

const ac = `<svg ${W}><rect width="300" height="190" fill="#C9CEC6"/><rect x="0" y="150" width="300" height="40" fill="#8E938B"/><rect x="40" y="40" width="220" height="56" rx="10" fill="#F4F5F1" stroke="#A9ADA4"/><rect x="52" y="78" width="196" height="8" rx="3" fill="#D9DCD4"/><circle cx="236" cy="56" r="4" fill="#5BBF73"/>${[0, 1, 2, 3, 4]
  .map((i) => `<path d="M${90 + i * 28} 96 q 3 14 0 24" stroke="#4F86B3" stroke-width="3" fill="none" opacity=".8"/><circle cx="${90 + i * 28}" cy="${128 + (i % 2) * 8}" r="3.5" fill="#4F86B3"/>`)
  .join("")}<ellipse cx="160" cy="165" rx="80" ry="8" fill="#4F86B3" opacity=".45"/><rect x="215" y="112" width="40" height="30" rx="4" fill="#2E3A44"/><rect x="220" y="117" width="30" height="20" fill="#5A7A90"/></svg>`;

const pipe = `<svg ${W}><rect width="300" height="190" fill="#8F9A97"/><rect x="0" y="140" width="300" height="50" fill="#5F7486"/><rect x="0" y="62" width="300" height="26" fill="#9AA3A8" stroke="#6D767B"/><rect x="138" y="56" width="24" height="38" fill="#7B858A"/>${[0, 1, 2, 3, 4, 5]
  .map((i) => `<path d="M150 88 q ${-30 + i * 12} 30 ${-40 + i * 16} 52" stroke="#BFD8EA" stroke-width="3" fill="none" opacity=".85"/>`)
  .join("")}<ellipse cx="150" cy="150" rx="120" ry="10" fill="#BFD8EA" opacity=".5"/><rect x="230" y="20" width="44" height="30" rx="4" fill="#C33" opacity=".85"/><text x="236" y="40" font-size="11" fill="#fff" font-family="sans-serif" font-weight="700">B1</text></svg>`;

export const DEMO_CASES: DemoCase[] = [
  {
    id: "ur",
    site: "DAT",
    area: "Floor 4 · DB-04",
    name: "Muhammad Asif",
    language: "ur",
    text: "ڈسٹری بیوشن بورڈ DB-04 میں 32 ایمپیئر کا بریکر جل گیا ہے، دھواں نکل رہا ہے اور جلنے کی بو آ رہی ہے۔ فوراً کسی کو بھیجیں۔",
    svg: breaker,
  },
  {
    id: "tl",
    site: "KDC",
    area: "Server Room 3F",
    name: "Ramon Dela Cruz",
    language: "tl",
    text: "Yung split AC sa server room 3F hindi lumalamig at tumutulo ang tubig sa sahig. Mainit na sa loob, pakiusap paki-check agad.",
    svg: ac,
  },
  {
    id: "ar",
    site: "RHQ",
    area: "Pump Room B1",
    name: "عبدالله القحطاني",
    language: "ar",
    text: "انفجار في ماسورة المياه الرئيسية في غرفة المضخات B1، المياه تغمر الأرضية بسرعة. نحتاج إغلاق المحبس الرئيسي فورًا.",
    svg: pipe,
  },
];
