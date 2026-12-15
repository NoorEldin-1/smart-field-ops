"use client";
import { useLocale, useTranslations } from "next-intl";
import type { PulseSummary } from "@/lib/pulse";

export function WasteStrip({ waste }: { waste: PulseSummary["waste"] }) {
  const t = useTranslations("assets.waste");
  const nf = new Intl.NumberFormat(useLocale() === "ar" ? "ar-SA-u-nu-latn" : "en-US");
  if (!waste.m3PerDay && !waste.kwhPerNight) {
    return (
      <div className="waste mt" data-testid="waste-strip">
        <b style={{ color: "var(--ok)" }}>{t("title")}</b>
        <span>{t("none")}</span>
        <span className="small muted" style={{ marginInlineStart: "auto" }}>
          {t("window")}
        </span>
      </div>
    );
  }
  return (
    <div className="waste mt" data-testid="waste-strip">
      <b style={{ color: "#8A5E1A" }}>{t("title")}</b>
      {waste.m3PerDay > 0 && <span>{t.rich("water", { n: nf.format(waste.m3PerDay), b: (c) => <b>{c}</b> })}</span>}
      {waste.kwhPerNight > 0 && <span>{t.rich("power", { n: nf.format(waste.kwhPerNight), b: (c) => <b>{c}</b> })}</span>}
      <span>
        <b>{t("money", { n: nf.format(waste.sarPerMonth) })}</b>
      </span>
      <span className="small muted" style={{ marginInlineStart: "auto" }}>
        {t("window")}
      </span>
    </div>
  );
}
