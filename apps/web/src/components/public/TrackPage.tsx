"use client";
import { useLocale, useTranslations } from "next-intl";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { PriorityTag, TradeTag } from "../ui/Tags";
import { PublicShell } from "./PublicReport";

interface Track {
  code: string;
  status: "OPEN" | "PARTS_READY" | "IN_PROGRESS" | "RESOLVED";
  priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  category: "ELECTRICAL" | "HVAC" | "PLUMBING" | "GENERAL";
  titleEn: string;
  titleAr: string;
  site: { nameEn: string; nameAr: string };
  technician: string | null;
  createdAt: string;
  respondedAt: string | null;
  resolvedAt: string | null;
}

export function TrackPage({ token }: { token: string }) {
  const t = useTranslations("public");
  const locale = useLocale();
  const { data, error } = useSWR<Track>(`/public/track/${encodeURIComponent(token)}`, fetcher, { refreshInterval: 10_000 });

  const steps = data
    ? [
        { label: t("sReceived"), done: true, sub: fmtDateTime(data.createdAt, locale) },
        { label: t("sAssigned"), done: !!data.technician, sub: data.technician ?? "—" },
        { label: t("sOnTheWay"), done: !!data.respondedAt, sub: data.respondedAt ? fmtDateTime(data.respondedAt, locale) : "—" },
        { label: t("sFixed"), done: data.status === "RESOLVED", sub: data.resolvedAt ? fmtDateTime(data.resolvedAt, locale) : "—" },
      ]
    : [];
  const nowIdx = steps.findIndex((s) => !s.done);

  return (
    <PublicShell>
      <main className="pub-main" style={{ maxWidth: 720, margin: "24px auto", width: "100%" }}>
        {error ? (
          <section className="pub-card" style={{ textAlign: "center", padding: 34 }}>
            <h1 style={{ fontSize: 24, justifyContent: "center" }}>{t("trackNotFound")}</h1>
          </section>
        ) : !data ? (
          <section className="pub-card">
            <div className="skel" style={{ height: 120 }} />
          </section>
        ) : (
          <section className="pub-card" data-testid="track">
            <div className="row between wrap">
              <h1 style={{ fontSize: 24 }}>{t("track")}</h1>
              <span className="code" style={{ fontSize: 18 }}>
                {data.code}
              </span>
            </div>
            <div className="row wrap mt">
              <PriorityTag p={data.priority} />
              <TradeTag trade={data.category} />
            </div>
            <h2 style={{ marginTop: 10 }}>{locale === "ar" ? data.titleAr : data.titleEn}</h2>
            <div className="small muted">{locale === "ar" ? data.site.nameAr : data.site.nameEn}</div>
            <div className="steps mt" style={{ gridTemplateColumns: "repeat(4,1fr)" }} aria-label={t("trackStatus")}>
              {steps.map((s, i) => (
                <div key={i} className={`step ${s.done ? "done" : i === nowIdx ? "now" : ""}`}>
                  <b>
                    {s.done ? "✓ " : ""}
                    {s.label}
                  </b>
                  {s.sub}
                </div>
              ))}
            </div>
            <p className="small muted mt">{t("trackUpdated")}</p>
          </section>
        )}
      </main>
    </PublicShell>
  );
}
