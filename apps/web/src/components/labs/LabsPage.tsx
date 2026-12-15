"use client";
import { useLocale, useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { usePathname, useRouter } from "@/i18n/routing";
import { fmtTime } from "@/lib/format";
import { AlertCardDto, AssetDto, fmtValue, HEALTH_TAG, PulseSummary, SensorDto } from "@/lib/pulse";
import { Dropdown } from "../ui/Dropdown";
import { SkeletonRows } from "../ui/Misc";
import { Seg } from "../ui/Seg";
import { useOpenAlert } from "../alerts/AlertDrawer";
import { DemoLab } from "./DemoLab";

// three.js loads only on this route, and only in the browser.
const LabCanvas = dynamic(() => import("../lab3d/LabCanvas"), {
  ssr: false,
  loading: () => <div className="lab-loading" />,
});

const MODELLED = ["CHILLER", "CRAC", "AHU", "PUMP"];

/** three.js is heavy: start it once the page is idle or the user touches it, so the first paint stays fast. */
function useWhenIdle(ms = 2500) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const go = () => setReady(true);
    const id = "requestIdleCallback" in window ? window.requestIdleCallback(go, { timeout: ms }) : setTimeout(go, ms);
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    events.forEach((e) => addEventListener(e, go, { once: true, passive: true }));
    return () => {
      if ("cancelIdleCallback" in window) window.cancelIdleCallback(id as number);
      clearTimeout(id as number);
      events.forEach((e) => removeEventListener(e, go));
    };
  }, [ms]);
  return ready;
}

function ReadingPath({ asset, sensor, alert }: { asset: AssetDto; sensor: SensorDto; alert?: AlertCardDto }) {
  const t = useTranslations("labs.path");
  const tr = useTranslations();
  const ar = useLocale() === "ar";
  const locale = useLocale();
  const { data: sum } = useSWR<PulseSummary>("/assets/summary", { refreshInterval: 5000 });
  const time = (iso: string | null | undefined) => (iso ? fmtTime(iso, locale) : "—");
  const steps: { name: string; sub: string; state: "done" | "drawn" | "now" | "" }[] = [
    { name: t("sensor"), sub: `${fmtValue(sensor.value, sensor.decimals)} ${sensor.unit} · ${t("every5s")}`, state: sensor.at ? "done" : "" },
    { name: t("gateway"), sub: t("gatewaySub", { site: ar ? asset.site.nameAr : asset.site.nameEn }), state: "drawn" },
    { name: t("network"), sub: t("networkSub"), state: "drawn" },
    { name: t("entrance"), sub: t("entranceSub", { time: time(sum?.lastIngestAt) }), state: sum?.lastIngestAt ? "done" : "" },
    { name: t("detector"), sub: t("detectorSub", { time: time(sum?.lastDetectorRunAt), score: asset.health.score ?? "?" }), state: sum?.lastDetectorRunAt ? "done" : "" },
    { name: t("alert"), sub: alert ? `${alert.code} · ${tr(`priority.${alert.severity}`)}` : t("noAlert"), state: alert ? "done" : "" },
    { name: t("workOrder"), sub: alert?.ticket ? alert.ticket.code : alert ? t("waiting") : "—", state: alert?.ticket ? "done" : alert ? "now" : "" },
  ];
  return (
    <div className="card mt">
      <div className="card-h">
        <h2>{t("title")}</h2>
        <span className="small muted">{t("following", { name: ar ? sensor.nameAr : sensor.nameEn })}</span>
      </div>
      <div className="steps path7" data-testid="reading-path">
        {steps.map((s, i) => (
          <div key={i} className={`step ${s.state === "done" ? "done" : s.state === "now" ? "now" : ""}`} style={s.state === "drawn" ? { borderTopStyle: "dashed" } : undefined}>
            <span className="muted">{i + 1}</span>
            <b>{s.name}</b>
            <div className="muted" dir="auto">
              {s.sub}
            </div>
            {s.state === "drawn" && (
              <span className="tag" style={{ marginTop: 4 }}>
                {t("drawn")}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function SensorLab() {
  const t = useTranslations("labs");
  const ta = useTranslations("assets");
  const ar = useLocale() === "ar";
  const openAlert = useOpenAlert();
  const { data: assets } = useSWR<AssetDto[]>("/assets");
  const { data: alerts } = useSWR<AlertCardDto[]>("/alerts?state=active");
  const [tag, setTag] = useState("KDC-CH-01");
  const [signal, setSignal] = useState<string | null>(null);
  const show3d = useWhenIdle();
  if (!assets) return <SkeletonRows n={4} />;
  const list = assets.filter((a) => MODELLED.includes(a.type)).sort((a, b) => a.tag.localeCompare(b.tag));
  const asset = list.find((a) => a.tag === tag) ?? list[0];
  if (!asset) return null;
  const sensor = asset.sensors.find((s) => s.signal === signal) ?? asset.sensors.find((s) => s.signal === "vibration") ?? asset.sensors[0];
  const alert = alerts?.find((a) => a.asset.tag === asset.tag);
  const name = (s: SensorDto) => (ar ? s.nameAr : s.nameEn);
  const lim = sensor.limits;

  return (
    <>
      <div className="grid lab-grid">
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <div className="row between wrap" style={{ padding: "14px 16px" }}>
            <div className="row wrap">
              <b>{ar ? asset.nameAr : asset.nameEn}</b>
              <span className="code muted">{asset.tag}</span>
              <span className={`tag ${HEALTH_TAG[asset.health.state]}`}>{ta(`state.${asset.health.state}`)}</span>
              {alert && (
                <button className="tag" onClick={() => openAlert(alert.code)}>
                  {alert.code}
                </button>
              )}
            </div>
            <Dropdown
              pill
              label={t("pickAsset")}
              value={asset.tag}
              onChange={(v) => {
                setTag(v);
                setSignal(null);
              }}
              options={list.map((a) => ({ value: a.tag, label: `${a.tag} · ${ar ? a.nameAr : a.nameEn}` }))}
            />
          </div>
          <div className="lab-stage" data-testid="lab-stage">
            {show3d ? <LabCanvas type={asset.type} sensors={asset.sensors} selected={sensor.signal} onSelect={setSignal} names={name} gatewayLabel={t("gateway")} /> : <div className="lab-loading" />}
            <span className="small muted lab-hint">{t("hint")}</span>
          </div>
        </div>
        <div className="card" data-testid="sensor-card">
          <h2>{ar ? sensor.deviceAr : sensor.deviceEn}</h2>
          <div className="row mt">
            <div className="big" style={{ fontSize: 30 }} dir="ltr">
              {fmtValue(sensor.value, sensor.decimals)} <small>{sensor.unit}</small>
            </div>
            <span className="tag ok live">
              <span className="dot" />
              {ta("live")}
            </span>
          </div>
          <table className="mt small">
            <tbody>
              <tr>
                <td className="muted">{t("measures")}</td>
                <td>{name(sensor)}</td>
              </tr>
              <tr>
                <td className="muted">{t("sends")}</td>
                <td>{t("every5s")}</td>
              </tr>
              <tr>
                <td className="muted">{t("range")}</td>
                <td dir="ltr">
                  {sensor.min}–{sensor.max} {sensor.unit}
                </td>
              </tr>
              {lim.warnHigh != null && (
                <tr>
                  <td className="muted">{t("warning")}</td>
                  <td>{ta("chart.warnAbove", { v: lim.warnHigh })}</td>
                </tr>
              )}
              {lim.critHigh != null && (
                <tr>
                  <td className="muted">{t("critical")}</td>
                  <td>{ta("chart.critAbove", { v: lim.critHigh })}</td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="list mt">
            {asset.sensors.map((s) => (
              <button key={s.id} className="row between lab-row" aria-pressed={s.signal === sensor.signal} onClick={() => setSignal(s.signal)}>
                <span>
                  <span style={{ color: s.level === "CRITICAL" ? "var(--crit)" : s.level === "WARNING" ? "var(--warn)" : "var(--ok)" }}>●</span> {name(s)}
                </span>
                <b dir="ltr">
                  {fmtValue(s.value, s.decimals)} {s.unit}
                </b>
              </button>
            ))}
          </div>
        </div>
      </div>
      <ReadingPath asset={asset} sensor={sensor} alert={alert} />
    </>
  );
}

export function LabsPage() {
  const t = useTranslations("labs");
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const lab = params.get("lab") === "demo" ? "demo" : "sensor";
  const set = (v: "sensor" | "demo") => router.replace(`${path}?lab=${v}`, { scroll: false });
  return (
    <section className="view on">
      <div className="pagehead">
        <div>
          <h1>{t("title")}</h1>
          <p className="sub">{t("sub")}</p>
        </div>
        <Seg
          label={t("title")}
          value={lab}
          onChange={set}
          options={[
            { value: "sensor", label: t("sensorLab") },
            { value: "demo", label: t("demoLab") },
          ]}
        />
      </div>
      {lab === "sensor" ? <SensorLab /> : <DemoLab />}
    </section>
  );
}
