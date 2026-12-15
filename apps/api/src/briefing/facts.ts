export interface BriefingFacts {
  criticalOpen: number;
  activeTickets: number;
  atRisk: { code: string; minutesLeft: number; site: string; siteAr: string }[];
  breached: number;
  shortfalls: { sku: string; name: string; nameAr: string; qty: number }[];
  needsReview: number;
  unassigned: number;
  openAlerts?: number;
  worstAsset?: { tag: string; name: string; nameAr: string; health: number } | null;
  wasteSarPerDay?: number;
  alertsWaiting?: { code: string; tag: string; titleEn: string; titleAr: string; severity: string }[];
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
  // Arabic-Indic digits count as the same numbers.
  const western = text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  return (western.match(/\d+(\.\d+)?/g) ?? []).every((n) => allowed.has(n));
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
  if (f.openAlerts && f.worstAsset) s.push(`${f.openAlerts} machine alert${f.openAlerts === 1 ? "" : "s"} open; ${f.worstAsset.name} (${f.worstAsset.tag}) is at health ${f.worstAsset.health}.`);
  if (f.wasteSarPerDay) s.push(`Night waste is costing about ${f.wasteSarPerDay} SAR a day.`);
  return s.join(" ");
}

/** Arabic version of the rule briefing; same facts, same numbers. */
export function templateBriefingAr(f: BriefingFacts): string {
  const s: string[] = [];
  s.push(f.criticalOpen > 0 ? `${f.criticalOpen} من البلاغات الحرجة مفتوحة من أصل ${f.activeTickets} بلاغًا نشطًا.` : `لا توجد بلاغات حرجة مفتوحة، وعدد البلاغات النشطة ${f.activeTickets}.`);
  if (f.atRisk.length) s.push(`البلاغ ${f.atRisk[0].code} في ${f.atRisk[0].siteAr} بقي له ${f.atRisk[0].minutesLeft} دقيقة للاستجابة.`);
  else if (f.breached) s.push(`${f.breached} من البلاغات تجاوزت زمن الاستجابة.`);
  else s.push("كل البلاغات النشطة داخل زمن الاستجابة.");
  if (f.shortfalls.length) s.push(`قطع يجب شراؤها: ${f.shortfalls.map((p) => `${p.qty}× ${p.nameAr}`).join("، ")}.`);
  else if (f.needsReview) s.push(`${f.needsReview} من البلاغات تحتاج مراجعة المشرف.`);
  else s.push("لا يوجد نقص في القطع.");
  if (f.openAlerts && f.worstAsset) s.push(`${f.openAlerts} من تنبيهات الأجهزة مفتوحة، وصحة ${f.worstAsset.nameAr} (${f.worstAsset.tag}) ${f.worstAsset.health}.`);
  if (f.wasteSarPerDay) s.push(`الهدر الليلي يكلف نحو ${f.wasteSarPerDay} ريال يوميًا.`);
  return s.join(" ");
}
