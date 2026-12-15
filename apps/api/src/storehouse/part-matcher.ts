import type { PredictedPart } from "@sfo/shared";

export interface CataloguePart {
  id: string;
  sku: string;
  nameEn: string;
  nameAr: string;
  category: string;
  keywords: string[];
}

const MAX_TEXT = 500;
const MAX_WORD = 64;

const STOP = new Set(["the", "a", "an", "of", "for", "and", "with", "new", "replacement", "unit", "x", "pcs", "piece", "set", "kit"]);

/** Normalises units so "32 amp", "32 Amps", "32 ایمپیئر" and "32A" all become "32a". */
export function normalise(text: string): string {
  // Bounded input and bounded quantifiers keep the regexes linear on hostile text.
  return text
    .slice(0, MAX_TEXT)
    .toLowerCase()
    .replace(/²/g, "")
    .replace(/(\d{1,6}(?:\.\d{1,3})?)\s{0,3}(amps?|ampere|a\b|ایمپیئر|امپیئر|أمبير|امبير|अम्पीयर|एम्पियर)/g, "$1a")
    .replace(/(\d{1,6}(?:\.\d{1,3})?)\s{0,3}(mm2|mm|مم|ملم)/g, "$1mm")
    .replace(/(\d{1,6}(?:\.\d{1,3})?)\s{0,3}(kw|كيلوواط)/g, "$1kw")
    .replace(/(\d{1,6}(?:\.\d{1,3})?)\s{0,3}(µf|uf|mfd)/g, "$1uf")
    .replace(/(\d{1,6}(?:\.\d{1,3})?)\s{0,3}(hp)/g, "$1hp");
}

export function tokenize(text: string): string[] {
  return normalise(text)
    .split(/[^\p{L}\p{N}.]+/u)
    .map((t) => t.replace(/^\.+|\.+$/g, ""))
    .filter((t) => t.length > 1 && !STOP.has(t));
}

const RATING = /^(\d+(\.\d+)?(a|mm|kw|uf|hp)|\d{3,})$/;
export const ratings = (tokens: Iterable<string>) => new Set([...tokens].filter((t) => RATING.test(t)));

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  // Loop bounds are plain numbers capped at MAX_WORD, never a length taken from the input.
  const n = Math.min(String(a).length, MAX_WORD);
  const m = Math.min(String(b).length, MAX_WORD);
  const prev = Array.from({ length: m + 1 }, (_, i) => i);
  for (let i = 1; i <= n; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= m; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

const fuzzy = (a: string, b: string) => {
  const max = Math.max(a.length, b.length);
  return max === 0 ? 0 : 1 - levenshtein(a, b) / max;
};

export function scorePart(predicted: PredictedPart, part: CataloguePart): number {
  const q = tokenize(predicted.search);
  if (q.length === 0) return 0;
  const words = new Set([part.nameEn, part.nameAr, part.sku, ...part.keywords].flatMap(tokenize));
  const qr = ratings(q);
  const pr = ratings(words);
  if (qr.size > 0 && pr.size > 0 && ![...qr].some((r) => pr.has(r))) return 0;
  const overlap = q.filter((t) => words.has(t)).length / q.length;
  const qs = normalise(predicted.search).trim();
  const fz = Math.max(fuzzy(qs, normalise(part.nameEn)), fuzzy(qs, normalise(part.nameAr)));
  const same = predicted.category === part.category ? 1 : 0;
  return 0.6 * overlap + 0.3 * fz + 0.1 * same;
}

/** Spec 4.6: best catalogue item at score >= acceptAt, ratings must agree. */
export function matchPart<T extends CataloguePart>(
  predicted: PredictedPart,
  catalogue: T[],
  acceptAt = 0.5,
): { part: T | null; score: number } {
  let best: T | null = null;
  let bestScore = 0;
  for (const p of catalogue) {
    const s = scorePart(predicted, p);
    if (s > bestScore) {
      best = p;
      bestScore = s;
    }
  }
  return bestScore >= acceptAt ? { part: best, score: bestScore } : { part: null, score: bestScore };
}
