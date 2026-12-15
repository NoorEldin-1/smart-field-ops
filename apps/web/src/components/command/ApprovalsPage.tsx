"use client";
import type { TicketDto } from "@sfo/shared";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { post, PurchaseRequest } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { usePathname, useRouter } from "@/i18n/routing";
import { Icon } from "../ui/Icon";
import { Empty, SkeletonRows, useDuration } from "../ui/Misc";
import { Seg } from "../ui/Seg";
import { PriorityTag, SourceBadge, StockTag, TradeTag } from "../ui/Tags";
import { CorrectionDialog } from "../tickets/CorrectionDialog";
import { useOpenTicket } from "../tickets/TicketDrawer";
import { siteName } from "../tickets/TicketRow";

/** The decider's name, remembered on this device. There are no accounts in the MVP. */
export function useDeciderName() {
  const [name, setName] = useState("");
  useEffect(() => setName(localStorage.getItem("sfo.name") ?? ""), []);
  const save = (v: string) => {
    setName(v);
    localStorage.setItem("sfo.name", v);
  };
  return [name, save] as const;
}

export function ApprovalsPage() {
  const t = useTranslations("approvals");
  const tr = useTranslations();
  const locale = useLocale();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const tab = params.get("tab") === "pr" ? "pr" : "review";
  const { data: review, mutate: mutateReview } = useSWR<TicketDto[]>("/tickets?active=true&review=true");
  const { data: prs, mutate: mutatePrs } = useSWR<PurchaseRequest[]>("/purchase-requests");
  const [name, setName] = useDeciderName();
  const [err, setErr] = useState("");
  const [correcting, setCorrecting] = useState<TicketDto | null>(null);
  const open = useOpenTicket();
  const dur = useDuration();
  const drafts = (prs ?? []).filter((p) => p.status === "DRAFT").length;

  const need = () => {
    if (!name.trim()) {
      setErr(tr("common.nameRequired"));
      return false;
    }
    setErr("");
    return true;
  };
  const approve = async (x: TicketDto) => {
    if (!need()) return;
    try {
      await post(`/tickets/${x.code}/correction`, { by: name, approve: true }, "PATCH");
      mutateReview();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const decide = async (code: string, d: "approve" | "reject") => {
    if (!need()) return;
    try {
      await post(`/purchase-requests/${code}/${d}`, { by: name });
      mutatePrs();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <section className="view on">
      <div className="pagehead">
        <div>
          <h1>{t("title")}</h1>
          <p className="sub">{t("sub")}</p>
        </div>
        <Seg
          label={t("title")}
          value={tab}
          onChange={(v) => router.replace(v === "pr" ? `${path}?tab=pr` : path)}
          options={[
            { value: "review", label: t("tabReview", { n: review?.length ?? 0 }) },
            { value: "pr", label: t("tabPr", { n: drafts }) },
          ]}
        />
      </div>
      <div className="card" style={{ padding: "12px 16px" }}>
        <label className="row wrap" style={{ gap: 10 }}>
          <span className="small muted">{tr("common.yourName")}</span>
          <input className="field" style={{ padding: "6px 10px", minWidth: 220 }} value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("common.yourNameHint")} data-testid="decider" />
        </label>
        {err && (
          <p className="err mt" role="alert">
            {err}
          </p>
        )}
      </div>

      {tab === "review" ? (
        !review ? (
          <SkeletonRows n={4} />
        ) : review.length === 0 ? (
          <div className="card mt">
            <Empty icon="check" title={t("emptyReview")} />
          </div>
        ) : (
          <div className="grid g2 mt">
            {review.map((x) => (
              <div key={x.code} className="card approval" data-ticket={x.code}>
                <div className="row between wrap">
                  <div className="row">
                    <span className="tag warn">● {t("lowConf", { pct: Math.round(x.confidence * 100) })}</span>
                    <span className="code muted">{x.code}</span>
                  </div>
                  <SourceBadge source={x.triageSource} />
                </div>
                <h3 style={{ marginTop: 10, fontSize: 15 }}>{locale === "ar" ? x.titleAr : x.titleEn}</h3>
                <div className="kv">
                  <div>
                    <span>{tr("correction.priority")}</span>
                    <b>
                      <PriorityTag p={x.priority} />
                    </b>
                  </div>
                  <div>
                    <span>{tr("correction.category")}</span>
                    <b>
                      <TradeTag trade={x.category} />
                    </b>
                  </div>
                  <div>
                    <span>{tr("drawer.technician")}</span>
                    <b>{x.technician?.name ?? tr("tickets.unassigned")}</b>
                  </div>
                  <div>
                    <span>{tr("drawer.deadline")}</span>
                    <b>{t("respondWithin", { time: dur(Math.round((new Date(x.slaDueAt).getTime() - new Date(x.createdAt).getTime()) / 60000)) })}</b>
                  </div>
                </div>
                <div className="small muted">
                  <Icon name="pin" /> {siteName(x.site, locale)}
                </div>
                <div className="row wrap mt" style={{ gap: 6 }}>
                  {x.parts.map((p, i) => (
                    <span key={i} className="row" style={{ gap: 4 }}>
                      <span className="tag">{(locale === "ar" ? p.nameAr : p.nameEn) ?? p.search}</span>
                      <StockTag s={p.status} />
                    </span>
                  ))}
                </div>
                <div className="row mt" style={{ justifyContent: "flex-end" }}>
                  <button className="btn ghost sm" onClick={() => open(x.code)}>
                    {tr("command.review")}
                  </button>
                  <button className="btn ghost sm" onClick={() => setCorrecting(x)}>
                    <Icon name="edit" /> {t("correct")}
                  </button>
                  <button className="btn sm" onClick={() => approve(x)}>
                    <Icon name="check" /> {t("approve")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : !prs ? (
        <SkeletonRows n={4} />
      ) : prs.length === 0 ? (
        <div className="card mt">
          <Empty icon="cart" title={t("emptyPr")} />
        </div>
      ) : (
        <div className="grid g2 mt">
          {prs.map((p) => (
            <PrCard key={p.code} p={p} onDecide={decide} />
          ))}
        </div>
      )}
      {correcting && <CorrectionDialog t={correcting} onClose={() => setCorrecting(null)} onSaved={() => mutateReview()} />}
    </section>
  );
}

export function PrCard({ p, onDecide }: { p: PurchaseRequest; onDecide?: (code: string, d: "approve" | "reject") => void }) {
  const t = useTranslations("approvals");
  const locale = useLocale();
  return (
    <div className="card approval" data-pr={p.code}>
      <div className="row between wrap">
        <div className="row">
          <span className={`tag ${p.status === "DRAFT" ? "warn" : p.status === "APPROVED" ? "ok" : "crit"}`}>
            {p.status === "DRAFT" ? t("prDraft") : p.status === "APPROVED" ? t("prApproved", { name: p.decidedBy ?? "" }) : t("prRejected", { name: p.decidedBy ?? "" })}
          </span>
          <span className="code muted">{p.code}</span>
        </div>
        <span className="small muted">{fmtDateTime(p.decidedAt ?? p.createdAt, locale)}</span>
      </div>
      <h3 style={{ marginTop: 10, fontSize: 15 }}>{t("prFor", { code: p.ticket?.code ?? "—" })}</h3>
      <div className="list mt">
        {p.lines.map((l, i) => (
          <div key={i} className="row between" style={{ padding: "8px 0" }}>
            <div>
              <div style={{ fontWeight: 500 }}>{locale === "ar" && l.nameAr ? l.nameAr : l.description}</div>
              <div className="small muted">
                {l.sku ?? "—"} · <span style={{ color: l.inCatalogue ? "var(--ok)" : "var(--crit)" }}>{l.inCatalogue ? t("inCatalogue") : t("notInCatalogue")}</span>
              </div>
            </div>
            <b>×{l.qty}</b>
          </div>
        ))}
      </div>
      {p.status === "DRAFT" && onDecide && (
        <div className="row mt" style={{ justifyContent: "flex-end" }}>
          <button className="btn ghost sm" onClick={() => onDecide(p.code, "reject")}>
            {t("rejectPr")}
          </button>
          <button className="btn sm" onClick={() => onDecide(p.code, "approve")}>
            <Icon name="check" /> {t("approvePr")}
          </button>
        </div>
      )}
    </div>
  );
}
