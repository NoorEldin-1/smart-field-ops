import { AssetWindow, Finding } from "./types";

/** Layer 0: is the data itself trustworthy? Findings here are SENSOR kind (never work orders). */
export const NO_DATA_MS = 30_000;
export const SILENT_MS = 120_000;
const WINDOW_MS = 120_000;

export function quality(a: AssetWindow): Finding[] {
  const out: Finding[] = [];
  const fresh = (s: AssetWindow["sensors"][number]) => s.lastAt != null && a.now - s.lastAt <= NO_DATA_MS;
  const siblingsAlive = a.sensors.filter(fresh).length;

  for (const s of a.sensors) {
    const recent = s.raw.filter((p) => p.at > a.now - WINDOW_MS);
    const name = { en: s.sig.nameEn, ar: s.sig.nameAr };
    const base = { kind: "SENSOR" as const, layer: 0 as const, level: "WATCH" as const, signal: s.signal, signals: [s.signal] };

    if (!fresh(s)) {
      if (!a.feedAlive) continue; // the whole feed is idle: not a sensor fault
      const silentFor = s.lastAt == null ? Infinity : a.now - s.lastAt;
      const silentWhileSiblings = silentFor >= SILENT_MS && siblingsAlive > 0;
      out.push({
        ...base,
        key: `quality:${s.signal}:nodata`,
        pattern: silentWhileSiblings ? "silent" : "no_data",
        score: silentWhileSiblings ? 0.9 : 0.6,
        titleEn: silentWhileSiblings ? `${name.en} sensor silent while the others report` : `No data from the ${name.en.toLowerCase()} sensor`,
        titleAr: silentWhileSiblings ? `مستشعر ${name.ar} صامت بينما تعمل بقية المستشعرات` : `لا بيانات من مستشعر ${name.ar}`,
        facts: { seconds: silentFor === Infinity ? "never" : Math.round(silentFor / 1000) },
      });
      continue;
    }
    if (recent.length < 6) continue;

    const bad = recent.filter((p) => !p.good).length / recent.length;
    if (bad >= 0.8) {
      out.push({
        ...base, key: `quality:${s.signal}:range`, pattern: "out_of_range", score: bad,
        titleEn: `${name.en} sensor reads outside its valid range`, titleAr: `مستشعر ${name.ar} يقرأ خارج نطاقه الصحيح`,
        facts: { min: s.sig.min, max: s.sig.max, value: recent[recent.length - 1].value },
      });
      continue;
    }

    const good = recent.filter((p) => p.good).map((p) => p.value);
    // Stuck: one value for 2 minutes on a signal that normally moves.
    if (s.sig.twin.noise > 0 && good.length >= 20 && good.every((v) => v === good[0])) {
      out.push({
        ...base, key: `quality:${s.signal}:stuck`, pattern: "stuck", score: 0.85,
        titleEn: `${name.en} sensor is stuck on one value`, titleAr: `مستشعر ${name.ar} عالق على قيمة واحدة`,
        facts: { value: good[0], minutes: 2 },
      });
      continue;
    }
    // Noisy: jumps between readings larger than 10% of the valid range on average.
    if (good.length >= 10) {
      let jump = 0;
      for (let i = 1; i < good.length; i++) jump += Math.abs(good[i] - good[i - 1]);
      const meanJump = jump / (good.length - 1);
      if (meanJump > 0.1 * (s.sig.max - s.sig.min)) {
        out.push({
          ...base, key: `quality:${s.signal}:noisy`, pattern: "noisy", score: 0.7,
          titleEn: `${name.en} sensor is noisy`, titleAr: `قراءات مستشعر ${name.ar} مضطربة`,
          facts: { meanJump: Number(meanJump.toFixed(2)) },
        });
      }
    }
  }
  return out;
}
