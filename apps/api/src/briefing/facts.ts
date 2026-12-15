export interface BriefingFacts {
  criticalOpen: number;
  activeTickets: number;
  atRisk: { code: string; minutesLeft: number; site: string }[];
  breached: number;
  shortfalls: { sku: string; name: string; qty: number }[];
  needsReview: number;
  unassigned: number;
}

/** Every number in the text must exist in the facts; otherwise the template is used. */
export function numbersAllowed(text: string, facts: BriefingFacts): boolean {
  const allowed = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === "number") allowed.add(String(v));
    else if (typeof v === "string") (v.match(/\d+(\.\d+)?/g) ?? []).forEach((n) => allowed.add(n));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(facts);
  return (text.match(/\d+(\.\d+)?/g) ?? []).every((n) => allowed.has(n));
}

export function templateBriefing(f: BriefingFacts): string {
  const s: string[] = [];
  s.push(
    f.criticalOpen > 0
      ? `${f.criticalOpen} critical ticket${f.criticalOpen === 1 ? "" : "s"} open out of ${f.activeTickets} active.`
      : `No critical tickets open; ${f.activeTickets} active in total.`,
  );
  if (f.atRisk.length) s.push(`${f.atRisk[0].code} at ${f.atRisk[0].site} has ${f.atRisk[0].minutesLeft} minutes left to respond.`);
  else if (f.breached) s.push(`${f.breached} ticket${f.breached === 1 ? " has" : "s have"} breached the response time.`);
  else s.push("Every active ticket is inside its response time.");
  if (f.shortfalls.length) s.push(`Parts to buy: ${f.shortfalls.map((p) => `${p.qty}× ${p.name}`).join(", ")}.`);
  else if (f.needsReview) s.push(`${f.needsReview} ticket${f.needsReview === 1 ? " needs" : "s need"} a supervisor's review.`);
  else s.push("No parts shortfalls.");
  return s.join(" ");
}
