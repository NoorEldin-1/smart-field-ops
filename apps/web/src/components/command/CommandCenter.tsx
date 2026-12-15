"use client";
import type { TicketDto } from "@sfo/shared";
import { useLocale, useTranslations } from "next-intl";
import useSWR from "swr";
import type { Briefing, PickCard, PurchaseRequest, Site, Stats, StockPart, Technician } from "@/lib/api";
import { fmtTime, PRIORITY_STYLE, seconds } from "@/lib/format";
import { Link } from "@/i18n/routing";
import { miniSite, SITE_KIND } from "../iso/engine";
import { Icon } from "../ui/Icon";
import { Bar, CountUp, Empty, SkeletonRows, Spark, TypeIn, useNow } from "../ui/Misc";
import { LiveTag, SourceBadge, StatusTag } from "../ui/Tags";
import { useOpenTicket } from "../tickets/TicketDrawer";
import { siteName, Thumb } from "../tickets/TicketRow";
import type { AlertCardDto } from "@/lib/pulse";
import { useOpenAlert } from "../alerts/AlertDrawer";
import { Hero } from "./Hero";

export function CommandCenter() {
  const t = useTranslations("command");
  const tr = useTranslations();
  const locale = useLocale();
  const now = useNow(60_000);
  const open = useOpenTicket();
  const { data: tickets } = useSWR<TicketDto[]>("/tickets?active=true");
  const { data: stats } = useSWR<Stats>("/stats/triage");
  const { data: brief } = useSWR<Briefing>(`/briefing?lang=${locale}`);
  const { data: picks } = useSWR<PickCard[]>("/store/picklist");
  const { data: prs } = useSWR<PurchaseRequest[]>("/purchase-requests");
  const { data: parts } = useSWR<StockPart[]>("/store/parts");
  const { data: techs } = useSWR<Technician[]>("/technicians");
  const { data: sites } = useSWR<Site[]>("/sites");
  const { data: alerts } = useSWR<AlertCardDto[]>("/alerts?state=active");
  const openAlert = useOpenAlert();
  const heroAlerts = (alerts ?? []).filter((a) => !a.ticket && a.kind !== "SENSOR");

  const active = tickets ?? [];
  const hour = Number(new Intl.DateTimeFormat("en", { hour: "numeric", hour12: false, timeZone: "Asia/Riyadh" }).format(now));
  const greet = hour < 12 ? t("morning") : hour < 17 ? t("afternoon") : t("evening");
  const dateStr = new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Riyadh" }).format(now);

  const critical = active.filter((x) => x.priority === "CRITICAL").length;
  const publicN = active.filter((x) => x.source === "PUBLIC").length;
  const langs = new Set(active.map((x) => x.originalLang).filter((x) => x && x !== "auto")).size;
  const avgConf = active.length ? Math.round((active.reduce((s, x) => s + x.confidence, 0) / active.length) * 100) : 0;
  const byTrade = (["ELECTRICAL", "HVAC", "PLUMBING", "GENERAL"] as const).map((k) => [k, active.filter((x) => x.category === k).length] as const);
  const byPrio = (["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((k) => ({ pct: active.length ? (active.filter((x) => x.priority === k).length / active.length) * 100 : 0, color: PRIORITY_STYLE[k].color }));
  const openNotResponded = active.filter((x) => !x.respondedAt);
  const breached = openNotResponded.filter((x) => new Date(x.slaDueAt) < now).length;
  const atRisk = openNotResponded.filter((x) => {
    const due = new Date(x.slaDueAt).getTime();
    const total = due - new Date(x.createdAt).getTime();
    return due >= now.getTime() && due - now.getTime() < total / 2;
  }).length;
  const onTime = active.length - breached - atRisk;
  const withParts = active.filter((x) => x.parts.length > 0);
  const partsInStock = withParts.length ? Math.round((withParts.filter((x) => x.parts.every((p) => p.reserved >= p.qty)).length / withParts.length) * 100) : null;
  const assigned = active.length ? Math.round((active.filter((x) => x.technician).length / active.length) * 100) : null;
  const slaPct = stats?.slaCompliance == null ? null : Math.round(stats.slaCompliance * 1000) / 10;
  const reservedUnits = (parts ?? []).reduce((s, p) => s + p.reserved, 0);
  const lowItems = (parts ?? []).filter((p) => p.low).length;
  const endOfDay = new Date(now);
  endOfDay.setHours(23, 59, 59, 999);
  const expiring = (parts ?? []).flatMap((p) => p.holds).filter((h) => h.expiresAt && new Date(h.expiresAt) <= endOfDay).length;
  const draftPrs = (prs ?? []).filter((p) => p.status === "DRAFT");
  const review = active.filter((x) => x.needsReview);
  const busy = (techs ?? []).filter((x) => x.jobs.some((j) => j.status !== "RESOLVED")).length;
  const freeTech = (techs ?? []).filter((x) => x.available && !x.jobs.some((j) => j.status !== "RESOLVED")).length;
  const avgTriage = stats ? Number(seconds(stats.avgTriageMs)) : 0;
  const gaugeFrac = Math.min(1, avgTriage / 15);
  const arc = (f: number) => {
    const a = Math.PI * (1 - f);
    return `M20 105a80 80 0 0 1 ${(100 + 80 * Math.cos(a) - 20).toFixed(1)} ${(-80 * Math.sin(a)).toFixed(1)}`;
  };

  return (
    <section className="view on">
      <div className="greet">
        {greet} · {dateStr}
      </div>
      <div className="pagehead">
        <h1>{t("title")}</h1>
        <div className="row">
          <LiveTag label={`${tr("common.live")} · ${fmtTime(now.toISOString(), locale)}`} />
          <span className="pill">{t("range", { sites: sites?.length ?? 5 })}</span>
        </div>
      </div>

      <Hero tickets={active} alerts={heroAlerts} onOpen={open} onOpenAlert={openAlert}>
        <div className="float brief">
          <div className="row between">
            <div className="row">
              <span className="ic" style={{ color: "var(--ai)" }}>
                <Icon name="spark" />
              </span>
              <h3>{t("briefing")}</h3>
            </div>
            {brief && <SourceBadge source={brief.source} />}
          </div>
          <p className="small mt" style={{ color: "var(--ink-2)" }} aria-live="polite">
            {brief ? <TypeIn text={brief.text} /> : <span className="skel" style={{ display: "block", height: 48 }} />}
          </p>
          {brief && (
            <div className="small muted mt">
              {t(brief.source === "ai" ? "briefSrcAi" : "briefSrcRules", { n: brief.facts.activeTickets, time: fmtTime(brief.at, locale) })}
            </div>
          )}
          <h3 className="mt" style={{ fontSize: 12.5 }}>
            {t("needs")}
          </h3>
          <div className="grid" style={{ gap: 8, marginTop: 8 }}>
            {brief && brief.needs.length === 0 && <div className="small muted">{t("noNeeds")}</div>}
            {brief?.needs.slice(0, 3).map((n, i) =>
              n.kind === "alert" ? (
                <button key={i} type="button" className="need crit" onClick={() => openAlert(n.code)} style={{ textAlign: "start", border: 0, cursor: "pointer" }}>
                  <span>♥</span>
                  <div>
                    <b>{t("needAlert", { tag: n.tag, title: n.title })}</b>
                    <div className="muted">{t("needAlertSub")}</div>
                  </div>
                </button>
              ) : n.kind === "sla" ? (
                <button key={i} type="button" className="need crit" onClick={() => open(n.code)} style={{ textAlign: "start", border: 0, cursor: "pointer" }}>
                  <span>●</span>
                  <div>
                    <b>{t("needSla", { code: n.code, min: n.minutesLeft })}</b>
                    <div className="muted">{t("needSlaSub")}</div>
                  </div>
                </button>
              ) : n.kind === "buy" ? (
                <Link key={i} href="/approvals?tab=pr" className="need warn">
                  <span>●</span>
                  <div>
                    <b>{t("needBuy", { qty: n.qty, name: n.name })}</b>
                    <div className="muted">{t("needBuySub")}</div>
                  </div>
                </Link>
              ) : (
                <Link key={i} href="/approvals" className="need warn">
                  <span>●</span>
                  <div>
                    <b>{t("needReview", { count: n.count })}</b>
                    <div className="muted">{t("needReviewSub")}</div>
                  </div>
                </Link>
              ),
            )}
          </div>
          <h3 className="mt" style={{ fontSize: 12.5 }}>
            {t("health")}
          </h3>
          <div className="grid" style={{ gap: 9, marginTop: 8 }}>
            {[
              [t("sla"), slaPct, "var(--ink)"],
              [t("partsInStock"), partsInStock, "var(--ok)"],
              [t("assigned"), assigned, "var(--warn)"],
            ].map(([label, v, color]) => (
              <div key={label as string}>
                <div className="row between small">
                  <span>{label}</span>
                  <b>{v === null ? t("noData") : `${v}%`}</b>
                </div>
                <div style={{ marginTop: 4 }}>
                  <Bar parts={[{ pct: (v as number | null) ?? 0, color: color as string }]} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="float gauge">
          <div className="row between">
            <h3>{t("gauge")}</h3>
            <Link href="/tickets" className="ic" aria-label={tr("nav.tickets")}>
              <Icon name="arrow" />
            </Link>
          </div>
          <svg viewBox="0 0 200 120" style={{ width: "100%", marginTop: 6 }} role="img" aria-label={`${avgTriage} s ${t("avgTriage")}`}>
            <path d="M20 105a80 80 0 0 1 160 0" fill="none" stroke="#E3E5DC" strokeWidth="12" strokeLinecap="round" />
            {gaugeFrac > 0 && <path d={arc(gaugeFrac)} fill="none" stroke={avgTriage <= 10 ? "var(--ok)" : "var(--warn)"} strokeWidth="12" strokeLinecap="round" />}
            <text x="100" y="92" textAnchor="middle" fontSize="30" fontWeight="500" fill="#1D231F">
              {avgTriage.toFixed(1)}s
            </text>
            <text x="100" y="110" textAnchor="middle" fontSize="10" fill="#7A8278">
              {t("avgTriage")}
            </text>
          </svg>
          <div className="row between small" style={{ textAlign: "center" }}>
            <div>
              <b>{onTime}</b>
              <div className="muted">{t("onTime")}</div>
            </div>
            <div>
              <b style={{ color: atRisk ? "var(--crit)" : undefined }}>{atRisk}</b>
              <div className="muted">{t("atRisk")}</div>
            </div>
            <div>
              <b style={{ color: breached ? "var(--crit)" : undefined }}>{breached}</b>
              <div className="muted">{t("breached")}</div>
            </div>
          </div>
        </div>
      </Hero>

      <div className="grid g4 mt">
        <Link href="/tickets" className="card">
          <div className="card-h">
            <h2>{t("kOpen")}</h2>
            <span className="ic">
              <Icon name="arrow" />
            </span>
          </div>
          <div className="big">
            <CountUp value={active.length} /> <small>{t("kActive")}</small>
          </div>
          <div className="delta">
            <span className="tag crit">{t("kCritical", { n: critical })}</span>
            <span>{t("kPublic", { n: publicN })}</span>
          </div>
          <div className="mt">
            <Bar parts={byPrio} />
          </div>
          <div className="row between small muted mt">
            {byTrade.map(([k, n]) => (
              <span key={k}>
                {tr(`trade.${k}`)} {n}
              </span>
            ))}
          </div>
        </Link>
        <div className="card">
          <div className="card-h">
            <h2>{t("kTriage")}</h2>
          </div>
          <div className="big">
            <CountUp value={avgTriage} decimals={1} /> <small>s</small>
          </div>
          <Spark seed={3} color="#2D6B67" />
          <div className="small muted">{t("kTriageSub", { langs, conf: avgConf })}</div>
        </div>
        <Link href="/store" className="card">
          <div className="card-h">
            <h2>{t("kStore")}</h2>
            <span className="ic">
              <Icon name="arrow" />
            </span>
          </div>
          <div className="big">
            <CountUp value={picks?.length ?? 0} /> <small>{t("kPicks")}</small>
          </div>
          <div className="delta">
            <span className={`tag ${draftPrs.length ? "warn" : ""}`}>{t("kPr", { n: draftPrs.length })}</span>
          </div>
          <div className="grid mt" style={{ gap: 6, fontSize: 12 }}>
            <div className="row between">
              <span>{t("kReserved")}</span>
              <b>{reservedUnits}</b>
            </div>
            <div className="row between">
              <span>{t("kLow")}</span>
              <b style={{ color: lowItems ? "var(--warn)" : undefined }}>{lowItems}</b>
            </div>
            <div className="row between">
              <span>{t("kExpiring")}</span>
              <b>{expiring}</b>
            </div>
          </div>
        </Link>
        <Link href="/technicians" className="card">
          <div className="card-h">
            <h2>{t("kTech")}</h2>
            <span className="ic">
              <Icon name="arrow" />
            </span>
          </div>
          <div className="big">
            <CountUp value={busy} /> <small>{t("kOnJob")}</small>
          </div>
          <div className="delta">
            <span className="tag ok">{t("kFree", { n: freeTech })}</span>
          </div>
          <Spark seed={7} color="#1D231F" />
        </Link>
      </div>

      <div className="grid g-7-5 mt">
        <div className="card">
          <div className="card-h">
            <h2>{t("pending")}</h2>
            <span className="small muted">{t("pendingN", { n: review.length + draftPrs.length })}</span>
          </div>
          {!tickets ? (
            <SkeletonRows n={3} />
          ) : review.length + draftPrs.length === 0 ? (
            <Empty icon="check" title={t("pendingEmpty")} />
          ) : (
            <div className="list">
              {review.slice(0, 3).map((x) => (
                <div key={x.code} className="row" style={{ padding: "11px 0" }}>
                  <Thumb t={x} size={40} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span className="tag warn">{tr("tickets.needsReview", { pct: Math.round(x.confidence * 100) })}</span>
                    <div style={{ fontWeight: 500, marginTop: 4 }}>{locale === "ar" ? x.titleAr : x.titleEn}</div>
                    <div className="small muted">
                      {x.code} · {siteName(x.site, locale)}
                    </div>
                  </div>
                  <button className="btn ghost sm" onClick={() => open(x.code)}>
                    {t("review")}
                  </button>
                </div>
              ))}
              {draftPrs.slice(0, 3).map((p) => (
                <div key={p.code} className="row" style={{ padding: "11px 0" }}>
                  <div className="thumb" style={{ width: 40, height: 40 }}>
                    <Icon name="cart" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span className="tag warn">{tr("approvals.prDraft")}</span>
                    <div style={{ fontWeight: 500, marginTop: 4 }}>{tr("approvals.prFor", { code: p.ticket?.code ?? "—" })}</div>
                    <div className="small muted">{p.lines.map((l) => `${locale === "ar" && l.nameAr ? l.nameAr : l.description} ×${l.qty}`).join(" · ")}</div>
                  </div>
                  <Link className="btn ghost sm" href="/approvals?tab=pr">
                    {t("review")}
                  </Link>
                </div>
              ))}
            </div>
          )}
          <div className="small muted mt">{t("autonomyNote")}</div>
        </div>
        <div className="card">
          <div className="card-h">
            <h2>{t("incidents")}</h2>
            <span className="small muted">{t("incidentsN", { n: active.length })}</span>
          </div>
          {!tickets ? (
            <SkeletonRows n={5} />
          ) : active.length === 0 ? (
            <Empty icon="check" title={t("incidentsEmpty")} />
          ) : (
            <div className="list">
              {active.slice(0, 6).map((x) => (
                <button key={x.code} type="button" className="row" style={{ padding: "9px 0", width: "100%", textAlign: "start", background: "none", border: 0, cursor: "pointer" }} onClick={() => open(x.code)}>
                  <Thumb t={x} size={36} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{locale === "ar" ? x.titleAr : x.titleEn}</div>
                    <div className="small muted">
                      {x.code} · {siteName(x.site, locale)}
                    </div>
                  </div>
                  <StatusTag s={x.status} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid g3 mt">
        {(sites ?? []).map((s) => {
          const list = active.filter((x) => x.site.code === s.code);
          const crit = list.filter((x) => x.priority === "CRITICAL").length;
          const cls = crit ? "crit" : list.length ? "warn" : "ok";
          const label = crit ? t("siteCritical", { n: crit }) : list.length ? t("siteActive", { n: list.length }) : t("siteNormal");
          return (
            <Link key={s.code} href={`/tickets?site=${s.code}`} className="card sitecard">
              <div className="scn">
                <div style={{ height: "100%" }} dangerouslySetInnerHTML={{ __html: miniSite(SITE_KIND[s.code] ?? "hq") }} />
                <span className={`tag ${cls} badge-float`}>{label}</span>
              </div>
              <div className="b row between">
                <div>
                  <b>{siteName(s, locale)}</b>
                  <div className="small muted">{locale === "ar" ? s.cityAr : s.cityEn}</div>
                </div>
                <span className="round">
                  <Icon name="arrow" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
