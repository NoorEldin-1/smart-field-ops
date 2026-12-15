"use client";
import { ASSET_TEMPLATES, AssetType } from "@sfo/shared";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { post, SettingsResponse } from "@/lib/api";
import { actorLabel } from "@/lib/actor";
import { fmtTime } from "@/lib/format";
import { AlertDetailDto, SEVERITY_TAG, wasteSar } from "@/lib/pulse";
import { LiveSpark } from "../assets/HealthRing";
import { Drawer } from "../ui/Drawer";
import { Icon } from "../ui/Icon";
import { SkeletonRows } from "../ui/Misc";
import { SourceBadge } from "../ui/Tags";
import { useOpenTicket } from "../tickets/TicketDrawer";

export function useOpenAlert() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  return (code: string) => {
    const p = new URLSearchParams(params.toString());
    p.set("alert", code);
    router.push(`${path}?${p.toString()}`, { scroll: false });
  };
}

export function AlertDrawerHost() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const t = useTranslations("alerts");
  const code = params.get("alert");
  const close = useCallback(() => {
    const p = new URLSearchParams(params.toString());
    p.delete("alert");
    const q = p.toString();
    router.replace(`${path}${q ? `?${q}` : ""}`, { scroll: false });
  }, [params, path, router]);
  return (
    <Drawer open={!!code} onClose={close} label={t("drawer")}>
      {code && <AlertView code={code} onClose={close} />}
    </Drawer>
  );
}

const STEP_DONE = (s: { at: string | null }) => !!s.at;
const mmss = (sec: number) => `+${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

function Pipeline({ a }: { a: AlertDetailDto }) {
  const t = useTranslations("alerts.pipeline");
  const locale = useLocale();
  const firstOpen = a.pipeline.findIndex((s) => !STEP_DONE(s));
  return (
    <div className="card mt">
      <h3>{t("title")}</h3>
      <div className="steps mt" data-testid="pipeline">
        {a.pipeline.map((s, i) => {
          const done = STEP_DONE(s);
          const cls = done ? "done" : i === firstOpen && ["OPEN", "ACKNOWLEDGED", "TICKETED"].includes(a.state) ? "now" : "";
          const sub = done
            ? i === 0
              ? t("at", { time: fmtTime(s.at!, locale) })
              : s.step === "dispatched" && a.ticketDetail?.technician
                ? `${locale === "ar" ? a.ticketDetail.technician.nameAr : a.ticketDetail.technician.name} · ${mmss(s.seconds ?? 0)}`
                : mmss(s.seconds ?? 0)
            : t("waiting");
          return (
            <div key={s.step} className={`step ${cls}`} data-step={s.step} data-done={done}>
              <b>
                {done ? "✓ " : ""}
                {t(s.step)}
              </b>
              <span className="muted" dir="auto">
                {sub}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const KNOWN_FACTS = ["value", "limit", "usual", "forecastHours", "nightsHit", "nights", "m3PerDay", "kwhPerNight", "minNightFlowLmin", "usualNightKw", "minutes", "seconds", "meanJump", "min", "max"];

/** Turns stored facts into readable lines: per-signal readings first, then the known figures. */
function factLines(a: AlertDetailDto, ar: boolean, t: (k: string, v?: Record<string, string | number>) => string) {
  const f = a.facts ?? {};
  const signals = ASSET_TEMPLATES[a.asset.type as AssetType]?.signals ?? [];
  const lines: string[] = [];
  for (const sig of signals) {
    if (typeof f[sig.key] !== "number") continue;
    const usual = f[`${sig.key}_usual`];
    const name = ar ? sig.nameAr : sig.nameEn;
    lines.push(usual != null ? t("factSignalUsual", { name, v: f[sig.key], unit: sig.unit, u: usual }) : t("factSignal", { name, v: f[sig.key], unit: sig.unit }));
  }
  const unit = typeof f.unit === "string" ? f.unit : "";
  for (const k of KNOWN_FACTS) if (f[k] != null) lines.push(t(`fact.${k}`, { v: f[k], unit }));
  return lines;
}

function Why({ a, tariffs }: { a: AlertDetailDto; tariffs?: { kwh: number; m3: number } }) {
  const t = useTranslations("alerts");
  const ar = useLocale() === "ar";
  const lines = factLines(a, ar, t as unknown as (k: string, v?: Record<string, string | number>) => string);
  const sar = a.kind === "WASTE" ? wasteSar(a.facts, tariffs) : null;
  return (
    <div className="card">
      <h3>{t("why")}</h3>
      <ul style={{ marginTop: 6, fontSize: 13, paddingInlineStart: 18, display: "grid", gap: 3 }} data-testid="why">
        {lines.slice(0, 8).map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
      {sar != null && tariffs && (
        <div className="waste mt" style={{ padding: 10 }}>
          <b>{t("sarMonth", { n: sar.toLocaleString("en-US") })}</b>
          <span className="small muted">{t("beforeVat", { m3: tariffs.m3.toFixed(2), kwh: tariffs.kwh.toFixed(2) })}</span>
        </div>
      )}
      <p className="small muted mt">{t("foundBy")}</p>
    </div>
  );
}

function DiagnosisPanel({ a }: { a: AlertDetailDto }) {
  const t = useTranslations("alerts.diagnosis");
  const ar = useLocale() === "ar";
  const d = a.diagnosis;
  if (!d)
    return (
      <div className="ai-panel mt">
        <b>{t("title")}</b>
        <p className="small muted mt">{t("pending")}</p>
      </div>
    );
  const steps = ar ? d.stepsAr : d.stepsEn;
  return (
    <div className="ai-panel mt" data-testid="diagnosis">
      <div className="row between">
        <b>✦ {t("title")}</b>
        <SourceBadge source={d.source === "ai" ? "ai" : "rules"} />
      </div>
      <p style={{ fontSize: 13, marginTop: 8 }}>{ar ? d.summaryAr : d.summaryEn}</p>
      {d.causes.length > 0 && (
        <>
          <div className="small muted mt">{t("causes")}</div>
          <div className="row wrap" style={{ gap: 6 }}>
            {d.causes.map((c) => (
              <span key={c} className="tag ai">
                {t.has(`pattern.${c}`) ? t(`pattern.${c}`) : c}
              </span>
            ))}
          </div>
        </>
      )}
      <div className="small muted mt">{t("steps")}</div>
      <ol style={{ fontSize: 12.5, paddingInlineStart: 18, marginTop: 4, display: "grid", gap: 4 }}>
        {steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      <div className="need warn mt">
        <span>⚠</span>
        <div>
          <b>{t("safety")}</b> {ar ? d.safetyAr : d.safetyEn}
        </div>
      </div>
      <p className="small muted mt">{d.source === "ai" ? t("disclaimerAi") : t("disclaimerRules")}</p>
    </div>
  );
}

function Evidence({ a }: { a: AlertDetailDto }) {
  const t = useTranslations("alerts");
  const series = a.evidence ? (a.signal && a.evidence[a.signal] ? a.evidence[a.signal] : Object.values(a.evidence)[0]) : null;
  return (
    <div className="card">
      <h3>{t("evidence")}</h3>
      <p className="small muted">{a.kind === "WASTE" ? t("evidenceNights") : t("evidence3h")}</p>
      {series && series.length > 1 ? <LiveSpark values={series.map((p) => p[1])} color="#1D231F" height={160} /> : <p className="small muted mt">{t("noEvidence")}</p>}
    </div>
  );
}

function Timeline({ a }: { a: AlertDetailDto }) {
  const t = useTranslations("alerts.timeline");
  const tAll = useTranslations();
  const locale = useLocale();
  return (
    <div className="card mt">
      <h3>{t("title")}</h3>
      <div className="tl mt" data-testid="timeline">
        {a.timeline.map((e, i) => (
          <div key={i} className={e.type === "diagnosed" ? "ai" : e.type === "escalated" ? "crit" : ""}>
            {t.has(e.type) ? t(e.type) : e.type} · {fmtTime(e.at, locale)} · {actorLabel(e.actor, tAll as never)}
          </div>
        ))}
      </div>
    </div>
  );
}

function WorkOrder({ a, onDone }: { a: AlertDetailDto; onDone: () => void }) {
  const t = useTranslations("alerts.wo");
  const tr = useTranslations();
  const ar = useLocale() === "ar";
  const openTicket = useOpenTicket();
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [dismissing, setDismissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setName(localStorage.getItem("sfo.name") ?? ""), []);
  const active = ["OPEN", "ACKNOWLEDGED"].includes(a.state);

  const act = async (path: string, body: object) => {
    setBusy(true);
    setErr(null);
    try {
      if (name.trim()) localStorage.setItem("sfo.name", name.trim());
      await post(`/alerts/${a.code}/${path}`, body);
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (a.ticketDetail) {
    const td = a.ticketDetail;
    return (
      <div className="card mt" data-testid="work-order">
        <h3>{t("title")}</h3>
        <div className="small muted">
          {tr(`priority.${td.priority}`)} · {td.technician ? (ar ? td.technician.nameAr : td.technician.name) : t("noTech")}
        </div>
        <ul style={{ fontSize: 12.5, paddingInlineStart: 18, marginTop: 6 }}>
          {td.parts.map((p, i) => (
            <li key={i}>
              {p.qty}× {ar ? p.nameAr : p.nameEn} · {t("reserved", { n: p.reserved })}
            </li>
          ))}
        </ul>
        <button className="btn ghost sm mt" onClick={() => openTicket(td.code)} data-testid="open-ticket">
          {td.code} ↗
        </button>
      </div>
    );
  }
  if (a.kind === "SENSOR" || !active) return null;
  const wo = a.workOrder;
  return (
    <div className="card mt" data-testid="work-order">
      <h3>{t("title")}</h3>
      {wo ? (
        <>
          <div className="small muted">
            {tr(`priority.${wo.triage.priority}`)} · {tr(`trade.${wo.triage.category}`)} · {t("technician")}{" "}
            <b style={{ color: "var(--ink)" }}>{wo.technician ? (ar ? wo.technician.nameAr : wo.technician.name) : t("noTech")}</b>
          </div>
          <ul style={{ fontSize: 12.5, paddingInlineStart: 18, marginTop: 6 }}>
            {wo.parts.map((p, i) => (
              <li key={i}>
                {p.qty}× {ar ? p.nameAr : p.nameEn} · {p.free >= p.qty ? t("inStock", { n: p.free }) : t("short", { n: p.qty - Math.max(0, p.free) })}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="small muted">{t("preparing")}</p>
      )}
      <label className="field mt">
        <span>{tr("common.yourName")}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("common.yourNameHint")} data-testid="alert-by" />
      </label>
      {dismissing ? (
        <>
          <label className="field mt">
            <span>{t("reason")}</span>
            <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="dismiss-reason" />
          </label>
          <div className="row mt">
            <button className="btn" disabled={busy || reason.trim().length < 3 || !name.trim()} onClick={() => act("dismiss", { by: name.trim(), reason: reason.trim() })}>
              {t("confirmDismiss")}
            </button>
            <button className="btn ghost" onClick={() => setDismissing(false)}>
              {tr("common.cancel")}
            </button>
          </div>
        </>
      ) : (
        <div className="row mt wrap">
          {a.action === "create" ? (
            <button className="btn" disabled={busy} onClick={() => act("work-order", { by: name.trim() || undefined })} data-testid="create-wo">
              {t("create")}
            </button>
          ) : (
            <button className="btn" disabled={busy || !wo} onClick={() => act("approve", { by: name.trim() || undefined })} data-testid="approve">
              {t("approve")}
            </button>
          )}
          {a.state === "OPEN" && (
            <button className="btn ghost" disabled={busy} onClick={() => act("ack", { by: name.trim() || undefined })}>
              {t("ack")}
            </button>
          )}
          <button className="btn ghost" onClick={() => setDismissing(true)} data-testid="dismiss">
            {t("dismiss")}
          </button>
        </div>
      )}
      {err && (
        <p className="small mt" role="alert" style={{ color: "var(--crit)" }}>
          {err}
        </p>
      )}
    </div>
  );
}

function AlertView({ code, onClose }: { code: string; onClose: () => void }) {
  const t = useTranslations("alerts");
  const tr = useTranslations();
  const ar = useLocale() === "ar";
  const { mutate } = useSWRConfig();
  const { data: a, mutate: reload } = useSWR<AlertDetailDto>(`/alerts/${code}`, { refreshInterval: 5000 });
  const { data: settings } = useSWR<SettingsResponse>("/settings");
  if (!a) return <SkeletonRows n={5} />;
  const tariffs = settings ? { kwh: Number(settings.values["tariff.kwh"]), m3: Number(settings.values["tariff.m3"]) } : undefined;
  const done = () => {
    void reload();
    void mutate((k) => typeof k === "string" && (k.startsWith("/alerts") || k.startsWith("/tickets") || k.startsWith("/assets")));
  };
  return (
    <div data-testid="alert-drawer" data-code={a.code}>
      <div className="row between">
        <div className="row wrap">
          <span className="code muted">{a.code}</span>
          <span className={`tag ${SEVERITY_TAG[a.severity]}`}>{tr(`priority.${a.severity}`)}</span>
          <span className="tag">{t(`kind.${a.kind}`)}</span>
          <span className="tag">{t(`state.${a.state}`)}</span>
          <span className="tag sim">{t("simulated")}</span>
        </div>
        <button className="round" onClick={onClose} aria-label={tr("common.close")}>
          <Icon name="x" />
        </button>
      </div>
      <h1 style={{ fontSize: 24, marginTop: 10 }}>{ar ? a.titleAr : a.titleEn}</h1>
      <div className="small muted">
        {ar ? a.asset.nameAr : a.asset.nameEn} · {a.asset.tag} · {ar ? a.site.nameAr : a.site.nameEn} ·{" "}
        <Link href={`/assets/${a.asset.tag}`} style={{ color: "var(--ai)" }} onClick={onClose}>
          {t("openAsset")}
        </Link>
      </div>
      <Pipeline a={a} />
      <div className="grid mt alert-cols">
        <div>
          <Why a={a} tariffs={tariffs} />
          <DiagnosisPanel a={a} />
        </div>
        <div>
          <Evidence a={a} />
          <Timeline a={a} />
          <WorkOrder a={a} onDone={done} />
        </div>
      </div>
    </div>
  );
}
