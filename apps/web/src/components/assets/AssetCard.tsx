"use client";
import { useLocale, useTranslations } from "next-intl";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { AssetDto, fmtValue, HEALTH_TAG, ReadingsDto } from "@/lib/pulse";
import { Link } from "@/i18n/routing";
import { HealthRing, LiveSpark } from "./HealthRing";

/** The signal a card shows: the one driving the score, else the first. */
export function mainSensor(a: AssetDto) {
  const top = [...a.health.drivers].sort((x, y) => y.penalty - x.penalty)[0];
  return a.sensors.find((s) => top && top.penalty > 0 && s.signal === top.signal) ?? a.sensors[0];
}

export function AssetCard({ asset, live }: { asset: AssetDto; live: number[] }) {
  const t = useTranslations("assets");
  const locale = useLocale();
  const ar = locale === "ar";
  const s = mainSensor(asset);
  // Tuple key: not refetched by live events; new points come from reading.batch.
  const { data } = useSWR<ReadingsDto>(["spark", asset.tag, s.signal], () => fetcher(`/assets/${asset.tag}/readings?signal=${s.signal}&range=1h`), {
    revalidateOnFocus: false,
  });
  const history = (data?.points ?? []).map((p) => p.value);
  const values = [...history, ...live].slice(-60);
  const state = asset.health.state;
  const color = state === "CRITICAL" ? "#B9442F" : state === "WATCH" || state === "WARNING" ? "#A86B12" : "#3E7A57";
  const value = live.length ? live[live.length - 1] : s.value;

  return (
    <Link href={`/assets/${asset.tag}`} className="card asset" data-testid={`asset-${asset.tag}`} style={{ display: "block", color: "inherit" }}>
      <div className="row">
        <HealthRing score={asset.health.score} label={t("healthOf", { score: asset.health.score ?? "?" })} />
        <div style={{ minWidth: 0 }}>
          <b>{ar ? asset.nameAr : asset.nameEn}</b>
          <div className="small muted">
            <span className="code">{asset.tag}</span> {t(`type.${asset.type}`)}
          </div>
        </div>
      </div>
      <div className="row between small mt">
        <span className="muted">{ar ? asset.site.nameAr : asset.site.nameEn}</span>
        <span className={`tag ${HEALTH_TAG[state]}`}>{t(`state.${state}`)}</span>
      </div>
      <div className="hr" />
      <div className="small muted">{ar ? s.nameAr : s.nameEn}</div>
      <div className="row between">
        <b style={{ fontSize: 20, fontWeight: 500 }} dir="ltr">
          {fmtValue(value, s.decimals)} <small className="muted">{s.unit}</small>
        </b>
        {asset.alerts.length > 0 ? (
          <span className={`tag ${asset.alerts.some((x) => x.severity === "CRITICAL" || x.severity === "HIGH") ? "crit" : "warn"}`}>
            {t("alertsN", { n: asset.alerts.length })}
          </span>
        ) : (
          <span className="tag ok live">
            <span className="dot" />
            {t("live")}
          </span>
        )}
      </div>
      <LiveSpark values={values} color={color} />
    </Link>
  );
}
