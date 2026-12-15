"use client";
import { READING_RANGES, ReadingRange } from "@sfo/shared";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import useSWR from "swr";
import { Link } from "@/i18n/routing";
import { fmtTime } from "@/lib/format";
import { AlertCardDto, AssetDto, Driver, fmtValue, HEALTH_TAG, ReadingsDto, SEVERITY_TAG } from "@/lib/pulse";
import { Empty, SkeletonRows } from "../ui/Misc";
import { Seg } from "../ui/Seg";
import { useOpenAlert } from "../alerts/AlertDrawer";
import { mainSensor } from "./AssetCard";
import { HealthRing } from "./HealthRing";
import { LimitsEditor } from "./LimitsEditor";
import { SignalChart } from "./SignalChart";

const LEVEL_COLOR: Record<string, string> = { NORMAL: "var(--ok)", WARNING: "var(--warn)", CRITICAL: "var(--crit)" };
const DRIVER_COLOR: Record<string, string> = { crit: "var(--crit)", warn: "var(--warn)", watch: "var(--warn)", ok: "var(--ok)", nodata: "var(--muted)" };

function Drivers({ drivers }: { drivers: Driver[] }) {
  const t = useTranslations("assets.drivers");
  const ar = useLocale() === "ar";
  if (!drivers.length) return <p className="small muted">{t("none")}</p>;
  const max = Math.max(1, ...drivers.map((d) => d.penalty));
  return (
    <div className="drv" data-testid="drivers">
      {drivers.slice(0, 6).map((d) => (
        <div className="r" key={d.signal}>
          <div className="row between">
            <span>{ar ? d.nameAr : d.nameEn}</span>
            <b dir="ltr">{d.value == null ? "—" : `${fmtValue(d.value, d.decimals)} ${d.unit}`}</b>
          </div>
          <div className="bar">
            <i style={{ width: `${Math.max(4, (d.penalty / max) * 100)}%`, background: DRIVER_COLOR[d.state] ?? "var(--ok)" }} />
          </div>
          <div className="small muted">
            {t(`state.${d.state}`)}
            {d.usual != null ? ` · ${t("usual", { v: fmtValue(d.usual, d.decimals) })}` : ""}
          </div>
        </div>
      ))}
    </div>
  );
}

export function AssetPage({ tag }: { tag: string }) {
  const t = useTranslations("assets");
  const locale = useLocale();
  const ar = locale === "ar";
  const openAlert = useOpenAlert();
  const { data: a, error } = useSWR<AssetDto>(`/assets/${tag}`);
  const [signal, setSignal] = useState<string | null>(null);
  const [range, setRange] = useState<ReadingRange>("6h");
  const sensor = a ? (a.sensors.find((s) => s.signal === signal) ?? mainSensor(a)) : null;
  const { data: readings } = useSWR<ReadingsDto>(sensor ? `/assets/${tag}/readings?signal=${sensor.signal}&range=${range}` : null);
  const { data: alerts } = useSWR<AlertCardDto[]>(`/alerts?state=active`);

  if (error) return <Empty icon="warn" title={t("notFound")} action={<Link href="/assets">{t("back")}</Link>} />;
  if (!a || !sensor) return <SkeletonRows n={4} />;
  const mine = (alerts ?? []).filter((x) => x.asset.tag === a.tag);

  return (
    <section className="view on">
      <Link href="/assets" className="small muted">
        {t("back")}
      </Link>
      <div className="pagehead">
        <div>
          <h1>
            {ar ? a.nameAr : a.nameEn} <span className="code tag">{a.tag}</span>
          </h1>
          <p className="sub">
            {t(`type.${a.type}`)} · {ar ? a.site.nameAr : a.site.nameEn} · {a.area}
            {a.servesServerRoom ? ` · ${t("servesServerRoom")}` : ""}
          </p>
        </div>
        <span className="tag sim">{t("simulated")}</span>
      </div>

      <div className="grid asset-top">
        <div className="card">
          <div className="row" style={{ gap: 18 }}>
            <HealthRing score={a.health.score} size={120} label={t("healthOf", { score: a.health.score ?? "?" })} />
            <div>
              <div className="small muted">{t("health")}</div>
              <span className={`tag ${HEALTH_TAG[a.health.state]}`} data-testid="health-state">
                {t(`state.${a.health.state}`)}
              </span>
              {a.health.at && <div className="small muted mt">{t("updatedAt", { time: fmtTime(a.health.at, locale) })}</div>}
            </div>
          </div>
          {mine.length > 0 && (
            <div className="mt" style={{ display: "grid", gap: 6 }}>
              <div className="small muted">{t("openAlerts")}</div>
              {mine.map((x) => (
                <button key={x.code} className="need warn" style={{ textAlign: "start" }} onClick={() => openAlert(x.code)}>
                  <span className={`tag ${SEVERITY_TAG[x.severity]}`}>{t(`severity.${x.severity}`)}</span>
                  <span>{ar ? x.titleAr : x.titleEn}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="card">
          <div className="card-h">
            <h2>{t("drivers.title")}</h2>
            <span className="tag">{t("drivers.rules")}</span>
          </div>
          <Drivers drivers={a.health.drivers} />
        </div>
      </div>

      <div className="card mt">
        <div className="card-h wrap">
          <div>
            <h2>{ar ? sensor.nameAr : sensor.nameEn}</h2>
            <div className="big" style={{ fontSize: 26, marginTop: 4 }} dir="ltr">
              {fmtValue(sensor.value, sensor.decimals)} <small>{sensor.unit}</small>
            </div>
          </div>
          <Seg label={t("chart.range")} value={range} onChange={setRange} options={READING_RANGES.map((r) => ({ value: r, label: t(`chart.r${r}`) }))} />
        </div>
        {readings ? <SignalChart data={readings} sensor={sensor} /> : <div style={{ height: 240 }} />}
        <div className="row small muted wrap" style={{ gap: 16 }}>
          <span>— {t("chart.value")}</span>
          {sensor.limits.warnHigh != null && <span style={{ color: "var(--warn)" }}>- - {t("chart.warnAbove", { v: sensor.limits.warnHigh })}</span>}
          {sensor.limits.critHigh != null && <span style={{ color: "var(--crit)" }}>··· {t("chart.critAbove", { v: sensor.limits.critHigh })}</span>}
          {sensor.limits.warnLow != null && <span style={{ color: "var(--warn)" }}>- - {t("chart.warnBelow", { v: sensor.limits.warnLow })}</span>}
          <span style={{ color: "var(--ok)" }}>▮ {t("chart.band")}</span>
          {readings?.forecast && <span style={{ color: "var(--ai)" }}>- - {t("chart.forecastNote", { h: readings.forecast.hours })}</span>}
        </div>
      </div>

      <div className="grid g2 mt">
        <div className="card">
          <div className="card-h">
            <h2>{t("sensors")}</h2>
            <span className="tag">{a.sensors.length}</span>
          </div>
          <table data-testid="sensors-table">
            <tbody>
              {a.sensors.map((s) => (
                <tr key={s.id} style={{ background: s.signal === sensor.signal ? "var(--ai-bg)" : undefined }}>
                  <td>
                    <span style={{ color: s.level ? LEVEL_COLOR[s.level] : "var(--muted)" }} aria-label={t(`level.${s.level ?? "none"}`)}>
                      ●
                    </span>{" "}
                    {ar ? s.nameAr : s.nameEn}
                    <div className="small muted">{ar ? s.deviceAr : s.deviceEn}</div>
                  </td>
                  <td style={{ textAlign: "end" }}>
                    <b dir="ltr">
                      {fmtValue(s.value, s.decimals)} {s.unit}
                    </b>
                  </td>
                  <td>
                    <button className="small muted" onClick={() => setSignal(s.signal)} aria-pressed={s.signal === sensor.signal}>
                      {t("showSignal")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <LimitsEditor sensor={sensor} tag={a.tag} />
      </div>
    </section>
  );
}
