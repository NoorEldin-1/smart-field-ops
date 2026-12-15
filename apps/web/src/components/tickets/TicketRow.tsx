"use client";
import type { TicketDto } from "@sfo/shared";
import { useLocale, useTranslations } from "next-intl";
import { fileUrl } from "@/lib/api";
import { PRIORITY_STYLE } from "@/lib/format";
import { Icon } from "../ui/Icon";
import { SlaText } from "../ui/Misc";
import { PriorityTag, StatusTag, TradeTag } from "../ui/Tags";

export function Thumb({ t, size = 48 }: { t: TicketDto; size?: number }) {
  const tr = useTranslations("tickets");
  const src = fileUrl(t.photoUrl);
  if (t.source === "SENSOR")
    return (
      <div className="thumb" style={{ width: size, height: size, background: "var(--ai-bg)", color: "var(--ai)", fontSize: 10, textAlign: "center", lineHeight: 1.1 }}>
        <span>
          <Icon name="heart" />
          {size > 40 && <><br />{tr("sensor")}</>}
        </span>
      </div>
    );
  if (src)
    return (
      <div className="thumb" style={{ width: size, height: size }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
      </div>
    );
  return (
    <div className="thumb" style={{ width: size, height: size, color: "var(--muted)" }}>
      <Icon name={t.audioUrl ? "mic" : "edit"} />
    </div>
  );
}

export function useTitle() {
  const locale = useLocale();
  return (x: { titleEn: string; titleAr: string }) => (locale === "ar" ? x.titleAr : x.titleEn);
}

export function siteName(s: { nameEn: string; nameAr: string }, locale: string) {
  return locale === "ar" ? s.nameAr : s.nameEn;
}

export function TicketRow({ t, onOpen }: { t: TicketDto; onOpen: (code: string) => void }) {
  const tr = useTranslations("tickets");
  const ln = useTranslations("langName");
  const locale = useLocale();
  const title = useTitle();
  const inStock = t.parts.filter((p) => p.reserved > 0).length;
  const toOrder = t.parts.filter((p) => p.reserved < p.qty).length;
  return (
    <div
      className="tk"
      role="button"
      tabIndex={0}
      onClick={() => onOpen(t.code)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen(t.code))}
      data-ticket={t.code}
    >
      <span className="prio" style={{ background: PRIORITY_STYLE[t.priority].color }} />
      <Thumb t={t} />
      <div style={{ minWidth: 0 }}>
        <div className="row wrap" style={{ gap: 6 }}>
          <PriorityTag p={t.priority} />
          <TradeTag trade={t.category} />
          <StatusTag s={t.status} />
          {t.needsReview && <span className="tag warn">{tr("needsReview", { pct: Math.round(t.confidence * 100) })}</span>}
          <span className="code muted">{t.code}</span>
        </div>
        <div style={{ fontWeight: 500, marginTop: 4 }}>{title(t)}</div>
        <div className="meta">
          <span>
            <Icon name="pin" /> {siteName(t.site, locale)}
          </span>
          <span>
            <Icon name="user" /> {t.technician?.name ?? tr("unassigned")}
          </span>
          {t.source !== "SENSOR" && t.originalLang && t.originalLang !== "auto" && (
            <span>
              <Icon name="voice" /> {tr("note", { lang: ln.has(t.originalLang) ? ln(t.originalLang as "en") : t.originalLang })}
            </span>
          )}
        </div>
      </div>
      <div className="end">
        <div>
          <SlaText slaDueAt={t.slaDueAt} respondedAt={t.respondedAt} status={t.status} />
        </div>
        {t.parts.length > 0 && (
          <div className="muted" style={{ marginTop: 4 }}>
            {inStock > 0 && (
              <>
                <span style={{ color: "var(--ok)" }}>●</span> {tr("inStock", { n: inStock })}{" "}
              </>
            )}
            {toOrder > 0 && (
              <>
                <span style={{ color: "var(--crit)" }}>●</span> {tr("toOrder", { n: toOrder })}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
