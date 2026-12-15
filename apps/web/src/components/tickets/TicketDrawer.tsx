"use client";
import type { TicketDto, TicketStatus } from "@sfo/shared";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import useSWR from "swr";
import { fetcher, fileUrl, post } from "@/lib/api";
import { fmtDateTime, fmtTime, formKey, minutesBetween, seconds, STOCK_TAG } from "@/lib/format";
import { usePathname, useRouter } from "@/i18n/routing";
import { Drawer } from "../ui/Drawer";
import { Icon } from "../ui/Icon";
import { SlaText } from "../ui/Misc";
import { PriorityTag, SourceBadge, StatusTag, StockTag, TradeTag } from "../ui/Tags";
import { CorrectionDialog } from "./CorrectionDialog";
import { siteName } from "./TicketRow";

/** Opens the ticket window when the URL has ?ticket=CODE, on any screen. */
export function TicketDrawerHost() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const t = useTranslations("drawer");
  const code = params.get("ticket");
  const close = useCallback(() => {
    const p = new URLSearchParams(params.toString());
    p.delete("ticket");
    const q = p.toString();
    router.replace(`${path}${q ? `?${q}` : ""}`, { scroll: false });
  }, [params, path, router]);
  return (
    <Drawer open={!!code} onClose={close} label={t("label")}>
      {code && <TicketView code={code} onClose={close} />}
    </Drawer>
  );
}

export function useOpenTicket() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  return (code: string) => {
    const p = new URLSearchParams(params.toString());
    p.set("ticket", code);
    router.push(`${path}?${p.toString()}`, { scroll: false });
  };
}

const RANK: TicketStatus[] = ["OPEN", "PARTS_READY", "IN_PROGRESS", "RESOLVED"];

function FormValue({ v }: { v: string | boolean | string[] }) {
  const t = useTranslations();
  const tv = (s: string) => (t.has(`formValue.${formKey(s)}`) ? t(`formValue.${formKey(s)}` as never) : s);
  if (typeof v === "boolean") return <b>{v ? t("form.yes") : t("form.no")}</b>;
  if (Array.isArray(v))
    return (
      <div className="row wrap" style={{ gap: 5, marginTop: 4 }}>
        {v.map((x) => (
          <span key={x} className="tag">
            {tv(x)}
          </span>
        ))}
      </div>
    );
  return <b>{v ? tv(v) : "—"}</b>;
}

const DANGER = new Set(["high fire risk", "exposed live wire", "active flooding", "server room critical"]);

function TicketView({ code, onClose }: { code: string; onClose: () => void }) {
  const tr = useTranslations();
  const locale = useLocale();
  const { data: t, mutate, error } = useSWR<TicketDto>(`/tickets/${code}`, fetcher);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [correcting, setCorrecting] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);

  if (error) return <p className="err">{(error as Error).message}</p>;
  if (!t) return <p className="muted">{tr("common.loading")}</p>;

  const move = async (to: TicketStatus) => {
    setBusy(true);
    setErr("");
    try {
      await mutate(await post<TicketDto>(`/tickets/${t.code}/transition`, { to, by: tr("common.supervisor") }), { revalidate: false });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const photo = fileUrl(t.photoUrl);
  const audio = fileUrl(t.audioUrl);
  const slaMin = Math.round(minutesBetween(t.createdAt, t.slaDueAt));
  const idx = RANK.indexOf(t.status);
  const stamp = { OPEN: t.createdAt, PARTS_READY: t.partsReadyAt, IN_PROGRESS: t.respondedAt, RESOLVED: t.resolvedAt };
  const reader = locale === "ar" ? t.descriptionAr : t.descriptionEn;
  const other = locale === "ar" ? t.descriptionEn : t.descriptionAr;
  const formEntries = Object.entries(t.form.fields ?? {});

  return (
    <>
      <div className="row between">
        <div className="row wrap">
          <span className="code muted">{t.code}</span>
          <PriorityTag p={t.priority} />
          <TradeTag trade={t.category} />
          <StatusTag s={t.status} />
          <span className="tag crit">
            <SlaText slaDueAt={t.slaDueAt} respondedAt={t.respondedAt} status={t.status} />
          </span>
          {t.needsReview && <span className="tag warn">{tr("tickets.needsReview", { pct: Math.round(t.confidence * 100) })}</span>}
        </div>
        <button className="round" onClick={onClose} aria-label={tr("common.close")}>
          ✕
        </button>
      </div>
      <h1 style={{ fontSize: 24, marginTop: 10 }}>{locale === "ar" ? t.titleAr : t.titleEn}</h1>
      <div className="small muted">
        <Icon name="pin" /> {siteName(t.site, locale)}
        {t.area ? ` · ${t.area}` : ""}
      </div>
      {t.source === "PUBLIC" && (
        <div className="small mt">
          <span className="tag">{tr("source.PUBLIC")}</span>
        </div>
      )}

      <div className="grid mt" style={{ gridTemplateColumns: "minmax(0,5fr) minmax(0,7fr)" }}>
        <div>
          <div className="photo" style={{ height: 230, display: "grid", placeItems: "center" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo ? <img src={photo} alt={locale === "ar" ? t.titleAr : t.titleEn} /> : <span className="muted small">{tr("drawer.noPhoto")}</span>}
          </div>
          {audio && (
            <div className="rec">
              <Icon name="mic" />
              <audio className="audio" controls src={audio} aria-label={tr("drawer.voice")} style={{ marginTop: 0 }} />
            </div>
          )}
          {t.attachments.length > 0 && (
            <div className="media-grid mt" style={{ paddingBottom: 0 }} aria-label={tr("drawer.attachments")}>
              {t.attachments.map((a) => {
                const src = fileUrl(a.url)!;
                return (
                  <a className="media-item" key={a.url} href={src} target="_blank" rel="noreferrer" title={a.name}>
                    {a.kind === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={src} alt={a.name} />
                    ) : a.kind === "video" ? (
                      <video src={src} controls preload="metadata" playsInline />
                    ) : (
                      <span className="media-doc">
                        <Icon name="file" size={22} />
                        <span>{a.name}</span>
                      </span>
                    )}
                  </a>
                );
              })}
            </div>
          )}
          <div className="ai-panel mt">
            <div className="row between">
              <b>
                <Icon name="spark" /> {tr("drawer.aiTriage")}
              </b>
              <SourceBadge source={t.triageSource} />
            </div>
            <div className="small muted mt">{tr("drawer.translation")}</div>
            <p style={{ fontSize: 13 }} dir={locale === "ar" ? "rtl" : "ltr"}>
              <span className="tag">{locale === "ar" ? "AR" : "EN"}</span> {reader}
            </p>
            <p style={{ fontSize: 13, marginTop: 6 }} dir={locale === "ar" ? "ltr" : "rtl"}>
              <span className="tag">{locale === "ar" ? "EN" : "AR"}</span> {other}
            </p>
            {t.originalText && (
              <details className="field mt" style={{ background: "#fff" }} open={showOriginal} onToggle={(e) => setShowOriginal((e.target as HTMLDetailsElement).open)}>
                <summary className="small">{tr("drawer.original", { lang: t.originalLang.toUpperCase() })}</summary>
                <p dir="auto" style={{ fontSize: 13, marginTop: 6, whiteSpace: "pre-wrap" }}>
                  {t.originalText}
                </p>
              </details>
            )}
            <div className="grid g2 mt" style={{ gap: 8 }}>
              <div className="field">
                <span>{tr("drawer.confidence")}</span>
                <b>{Math.round(t.confidence * 100)}%</b>
              </div>
              <div className="field">
                <span>{tr("drawer.triageTime")}</span>
                <b className="ltr">{tr("time.s", { n: seconds(t.triageMs) })}</b>
              </div>
            </div>
            <div className="small muted mt">
              {t.triageReason && (
                <>
                  <b>{tr("drawer.why")}:</b> <span lang="en">{t.triageReason}</span>{" "}
                </>
              )}
              {tr("drawer.slaNote", { min: slaMin })}
            </div>
          </div>
        </div>

        <div>
          <div className="card">
            <div className="row between">
              <h2>{tr("drawer.form")}</h2>
              <span className="code muted">{t.form.template}</span>
            </div>
            <div className="grid g2 mt" style={{ gap: 8 }}>
              {formEntries
                .filter(([, v]) => !Array.isArray(v))
                .map(([k, v]) => (
                  <div key={k} className={`field${typeof v === "boolean" ? (v && /shutdown|shutoff|safety|refrigerant/.test(k) ? " crit" : "") : DANGER.has(String(v)) ? " crit" : ""}`}>
                    <span>{tr.has(`form.${k}`) ? tr(`form.${k}` as never) : k}</span>
                    <FormValue v={v} />
                  </div>
                ))}
            </div>
            {formEntries
              .filter(([, v]) => Array.isArray(v))
              .map(([k, v]) => (
                <div key={k} className="field mt">
                  <span>{tr.has(`form.${k}`) ? tr(`form.${k}` as never) : k}</span>
                  <FormValue v={v} />
                </div>
              ))}
            {t.danger && <div className="need crit mt">{tr("drawer.danger")}</div>}
            <div className="row mt">
              <button className="btn ghost sm" onClick={() => setCorrecting(true)}>
                <Icon name="edit" /> {tr("drawer.correct")}
              </button>
              <span className="small muted">{tr("drawer.corrNote")}</span>
            </div>
          </div>

          <div className="card mt">
            <h2>{tr("drawer.parts")}</h2>
            {t.parts.length === 0 ? (
              <p className="small muted mt">{tr("drawer.noParts")}</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="mt">
                  <thead>
                    <tr>
                      <th>{tr("drawer.colPart")}</th>
                      <th>{tr("drawer.colQty")}</th>
                      <th>{tr("drawer.colStock")}</th>
                      <th>{tr("drawer.colShelf")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.parts.map((p, i) => (
                      <tr key={i}>
                        <td>
                          <b style={{ fontWeight: 500 }}>{(locale === "ar" ? p.nameAr : p.nameEn) ?? p.search}</b>
                          {p.sku && <div className="code muted">{p.sku}</div>}
                          {p.reason && (
                            <div className="small muted" lang="en">
                              {p.reason}
                            </div>
                          )}
                        </td>
                        <td>{p.qty}</td>
                        <td>
                          <StockTag s={p.status} />
                          {p.status === "IN_STOCK" && <div className="small" style={{ color: "var(--ok)" }}>{tr("drawer.reservedN", { n: p.reserved })}</div>}
                          {p.status === "PARTIAL" && <div className="small muted">{tr("drawer.partialN", { r: p.reserved, q: p.qty })}</div>}
                          {p.reserved < p.qty && (
                            <div className="small" style={{ color: "var(--crit)" }}>
                              <Icon name="cart" /> {tr("drawer.toOrderN", { n: p.qty - p.reserved })}
                            </div>
                          )}
                          {!p.sku && <div className="small muted">{tr("drawer.notInCatalogue")}</div>}
                          {p.reserved > 0 && t.status !== "RESOLVED" && (
                            <div className="small muted">{p.holdExpiresAt ? tr("drawer.holdExpires", { time: fmtDateTime(p.holdExpiresAt, locale) }) : tr("drawer.holdKept")}</div>
                          )}
                        </td>
                        <td>{p.location ? <span className="shelf">{p.location}</span> : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card mt">
            <h2>{tr("drawer.lifecycle")}</h2>
            <div className="steps mt" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
              {RANK.map((s, i) => (
                <div key={s} className={`step ${i <= idx ? "done" : i === idx + 1 ? "now" : ""}`}>
                  <b>
                    {i <= idx ? "✓ " : ""}
                    {tr(`status.${s}`)}
                  </b>
                  {stamp[s] ? fmtDateTime(stamp[s]!, locale) : "—"}
                </div>
              ))}
            </div>
            <div className="grid g3 mt" style={{ gap: 8 }}>
              <div className="field">
                <span>{tr("drawer.reportedBy")}</span>
                <b>{t.reporterName}</b>
              </div>
              <div className="field">
                <span>{tr("drawer.technician")}</span>
                <b>{t.technician?.name ?? tr("tickets.unassigned")}</b>
              </div>
              <div className="field">
                <span>{tr("drawer.deadline")}</span>
                <b>{fmtDateTime(t.slaDueAt, locale)}</b>
              </div>
            </div>
            {t.status !== "RESOLVED" && (
              <div className="row mt wrap">
                {t.status === "OPEN" && t.parts.some((p) => p.reserved > 0) && (
                  <button className="btn ghost" disabled={busy} onClick={() => move("PARTS_READY")}>
                    <Icon name="box" /> {tr("drawer.markReady")}
                  </button>
                )}
                {idx < 2 && (
                  <button className="btn" disabled={busy} onClick={() => move("IN_PROGRESS")}>
                    <Icon name="play" /> {tr("drawer.start")}
                  </button>
                )}
                <button className={idx < 2 ? "btn ghost" : "btn"} disabled={busy} onClick={() => move("RESOLVED")}>
                  <Icon name="check" /> {tr("drawer.resolve")}
                </button>
              </div>
            )}
            {err && <p className="err mt">{err}</p>}
          </div>

          <div className="card mt">
            <div className="row between">
              <h2>{tr("drawer.dispatchLog")}</h2>
              <span className="tag sim">{tr("common.simulated")}</span>
            </div>
            <div className="list mt">
              {(t.messages ?? []).map((m) => (
                <div key={m.id} style={{ padding: "10px 0" }}>
                  <div className="row between small">
                    <span>
                      <b>{tr.has(`tech.role.${m.role}`) ? tr(`tech.role.${m.role}` as never) : m.role}</b> <span className="muted">{m.recipient}</span>{" "}
                      <span className="code muted">{tr(`tech.channel.${m.channel}`)}</span>
                    </span>
                    <span className="muted">{fmtTime(m.createdAt, locale)}</span>
                  </div>
                  <div style={{ fontSize: 13, marginTop: 3 }} lang="en" dir="ltr">
                    {m.body}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card mt">
            <h2>{tr("drawer.timeline")}</h2>
            <div className="tl mt">
              {(t.events ?? []).map((e) => (
                <div key={e.id} className={e.type === "triaged" ? "ai" : e.type.startsWith("sla") || e.type === "unassigned" ? "crit" : ""}>
                  {tr.has(`events.${e.type.replace(/\./g, "_")}`) ? tr(`events.${e.type.replace(/\./g, "_")}` as never) : e.type} · {fmtTime(e.createdAt, locale)} · {e.actor === "AI model" ? tr("common.aiModel") : e.actor === "Rules" ? tr("common.rules") : e.actor}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      {correcting && <CorrectionDialog t={t} onClose={() => setCorrecting(false)} onSaved={(x) => mutate(x, { revalidate: true })} />}
    </>
  );
}

export { STOCK_TAG };
