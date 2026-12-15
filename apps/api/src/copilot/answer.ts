/** Rule answers for Ask Field-Ops, built only from tool results. */
type Result = { tool: string; result: object };
type R = Record<string, unknown>;

export function textNumbersAllowed(text: string, facts: unknown): boolean {
  const allowed = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === "number") {
      allowed.add(String(v));
      allowed.add(String(Math.round(v)));
    } else if (typeof v === "string") (v.match(/\d+(\.\d+)?/g) ?? []).forEach((n) => allowed.add(n));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(facts);
  const western = text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  return (western.match(/\d+(\.\d+)?/g) ?? []).every((n) => allowed.has(n));
}

function line(r: Result, ar: boolean): string | null {
  const x = r.result as R;
  if (x.error) return ar ? `تعذر: ${x.error}` : `Could not do that: ${x.error}`;
  if (x.needsConfirmation) return ar ? `اقتراح بانتظار تأكيدك: ${x.proposal}.` : `Proposal waiting for your confirmation: ${x.proposal}.`;
  switch (r.tool) {
    case "sla_risk": {
      // atRisk holds only tickets still inside their deadline; late counts the ones past it.
      const a = (x.atRisk as R[]) ?? [];
      const late = (x.late as number) ?? 0;
      if (!a.length && !late) return ar ? "لا توجد بلاغات بانتظار الاستجابة." : "No ticket is waiting for a response.";
      if (!a.length) return ar ? `${late} بلاغات تجاوزت المهلة ولم يُستجب لها بعد.` : `${late} tickets are past their deadline with no response yet.`;
      const first = a[0];
      return ar
        ? `أقرب بلاغ للمهلة ${first.code} في ${first.siteAr ?? first.site}، بقي ${first.minutesLeft} دقيقة${late ? `، و${late} تجاوزت المهلة` : ""}.`
        : `${first.code} at ${first.site} is closest to its deadline with ${first.minutesLeft} minutes left${late ? `; ${late} already past it` : ""}.`;
    }
    case "list_tickets": {
      const t = (x.tickets as R[]) ?? [];
      const n = (x.total as number) ?? t.length;
      const more = n > 4 ? (ar ? ` و${n - 4} غيرها` : ` and ${n - 4} more`) : "";
      return ar ? `${n} بلاغات نشطة: ${t.slice(0, 4).map((i) => i.code).join("، ")}${more}.` : `${n} active tickets: ${t.slice(0, 4).map((i) => i.code).join(", ")}${more}.`;
    }
    case "ticket":
      return ar
        ? `${x.code}: الحالة ${x.status}، الأولوية ${x.priority}، الفني ${x.technician ?? "غير محدد"}.`
        : `${x.code} is ${x.status}, priority ${x.priority}, technician ${x.technician ?? "none"}.`;
    case "stock": {
      const p = (x.parts as R[]) ?? [];
      if (!p.length) return ar ? "لا يوجد نقص في المخزون." : "No part is low on stock.";
      return ar
        ? `قطع منخفضة: ${p.slice(0, 4).map((i) => `${i.nameAr} (${i.free} متاح)`).join("، ")}.`
        : `Low on stock: ${p.slice(0, 4).map((i) => `${i.name} (${i.free} free)`).join(", ")}.`;
    }
    case "technician_load": {
      const t = (x.technicians as R[]) ?? [];
      const top = t[0];
      return top ? (ar ? `أكثر الفنيين انشغالًا ${top.name} بعدد ${top.active} بلاغات.` : `Busiest technician: ${top.name} with ${top.active} active tickets.`) : null;
    }
    case "asset_health": {
      const alerts = (x.alerts as R[]) ?? [];
      const drivers = ((x.drivers as R[] | null) ?? []).filter((d) => (d.penalty as number) > 0).slice(0, 2).map((d) => (ar ? d.nameAr : d.nameEn));
      const health = x.health ?? (ar ? "غير معروفة" : "unknown");
      return ar
        ? `${x.nameAr} (${x.tag}): الصحة ${health}${drivers.length ? `، بسبب ${drivers.join(" و")}` : ""}${alerts.length ? `، وتنبيه مفتوح: ${alerts[0].title}` : ""}.`
        : `${x.name} (${x.tag}) health is ${health}${drivers.length ? `, driven by ${drivers.join(" and ")}` : ""}${alerts.length ? `; open alert: ${alerts[0].title}` : ""}.`;
    }
    case "alert_evidence": {
      const a = (x.alerts as R[]) ?? [];
      if (!a.length) return ar ? "لا توجد تنبيهات مفتوحة على الأجهزة." : "No open machine alerts.";
      return ar ? `${a.length} تنبيهات مفتوحة، أحدثها ${a[0].code} على ${a[0].asset}.` : `${a.length} open alerts; latest ${a[0].code} on ${a[0].asset}: ${a[0].title}.`;
    }
    case "night_waste": {
      const w = (x.waste as R[]) ?? [];
      if (!w.length) return ar ? "لا يوجد هدر ليلي مرصود." : "No night waste found.";
      const total = w.reduce((s, i) => s + ((i.sarPerDay as number) ?? 0), 0);
      return ar ? `هدر ليلي على ${w.length} أجهزة بنحو ${total} ريال يوميًا.` : `Night waste on ${w.length} meters, about ${total} SAR a day.`;
    }
  }
  return null;
}

export function ruleAnswer(results: Result[], lang: "en" | "ar"): string {
  const ar = lang === "ar";
  const lines = results.map((r) => line(r, ar)).filter(Boolean);
  return lines.length ? lines.join(" ") : ar ? "لم أجد ما يجيب على السؤال." : "I found nothing that answers that.";
}

export function suggestionsFor(results: Result[], lang: "en" | "ar"): string[] {
  const used = new Set(results.map((r) => r.tool));
  const all: [string, string, string][] = [
    ["sla_risk", "What is at risk right now?", "ما البلاغات المعرضة للتأخر الآن؟"],
    ["stock", "Which parts are low?", "ما القطع المنخفضة في المخزون؟"],
    ["night_waste", "How much are we wasting at night?", "كم الهدر الليلي؟"],
    ["technician_load", "Who is the busiest technician?", "من أكثر الفنيين انشغالًا؟"],
    ["alert_evidence", "Show the open alerts", "اعرض التنبيهات المفتوحة"],
  ];
  return all.filter(([t]) => !used.has(t)).slice(0, 3).map(([, en, ar]) => (lang === "ar" ? ar : en));
}
