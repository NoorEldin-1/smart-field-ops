"use client";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { API, post } from "@/lib/api";
import { AssetDto, SEVERITY_TAG } from "@/lib/pulse";
import { Dropdown } from "../ui/Dropdown";
import { Empty } from "../ui/Misc";
import { Seg } from "../ui/Seg";
import { useOpenAlert } from "../alerts/AlertDrawer";

interface Catalog {
  stories: { id: string; nameEn: string; nameAr: string; assetTag: string; fault: string; backdateHours?: number }[];
  faults: { id: string; nameEn: string; nameAr: string; types: string[] }[];
}
interface Running {
  id: string;
  fault: string;
  nameEn: string;
  nameAr: string;
  asset: { tag: string; nameEn: string; nameAr: string };
  rampMinutes: number;
  startedAt: string;
  startedBy: string;
  progress: number;
  alert: { code: string; severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" } | null;
}

type Ramp = "1" | "10" | "60";

export function DemoLab() {
  const t = useTranslations("labs.demo");
  const tr = useTranslations();
  const ar = useLocale() === "ar";
  const openAlert = useOpenAlert();
  const { mutate } = useSWRConfig();
  const { data: catalog } = useSWR<Catalog>("/demo/catalog");
  const { data: assets } = useSWR<AssetDto[]>("/assets");
  const { data: running, mutate: reload } = useSWR<Running[]>("/demo/faults", { refreshInterval: 3000 });
  const [tag, setTag] = useState("KDC-CH-01");
  const [fault, setFault] = useState("bearing_wear");
  const [ramp, setRamp] = useState<Ramp>("1");
  const [story, setStory] = useState<string | null>("bearing");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const asset = assets?.find((a) => a.tag === tag);
  const faults = useMemo(() => catalog?.faults.filter((f) => !asset || f.types.includes(asset.type)) ?? [], [catalog, asset]);
  useEffect(() => {
    if (faults.length && !faults.some((f) => f.id === fault)) setFault(faults[0].id);
  }, [faults, fault]);
  const chosen = catalog?.stories.find((s) => s.id === story);

  const refresh = () => {
    void reload();
    void mutate((k) => typeof k === "string" && (k.startsWith("/alerts") || k.startsWith("/assets")));
  };
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      refresh();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const by = () => localStorage.getItem("sfo.name") || tr("common.supervisor");
  const start = () =>
    chosen
      ? run(() => post(`/demo/stories/${chosen.id}`, { rampMinutes: Number(ramp), by: by() }), t("started"))
      : run(() => post("/demo/faults", { assetTag: tag, fault, rampMinutes: Number(ramp), by: by() }), t("started"));

  return (
    <div className="grid g2">
      <div className="card" data-testid="demo-start">
        <h2>{t("startTitle")}</h2>
        <div className="small muted mt">{t("stories")}</div>
        <div className="chips mt">
          {catalog?.stories.map((s) => (
            <button
              key={s.id}
              className={`chip story${story === s.id ? " on" : ""}`}
              onClick={() => {
                setStory(s.id);
                setTag(s.assetTag);
                setFault(s.fault);
              }}
              data-testid={`story-${s.id}`}
            >
              {ar ? s.nameAr : s.nameEn}
            </button>
          ))}
        </div>
        <div className="grid g2 mt" style={{ gap: 10 }}>
          <div className="field">
            <span>{t("asset")}</span>
            <Dropdown
              label={t("asset")}
              value={tag}
              onChange={(v) => {
                setTag(v);
                setStory(null);
              }}
              options={(assets ?? []).map((a) => ({ value: a.tag, label: `${a.tag} · ${ar ? a.nameAr : a.nameEn}` }))}
            />
          </div>
          <div className="field">
            <span>{t("fault")}</span>
            <Dropdown
              label={t("fault")}
              value={fault}
              onChange={(v) => {
                setFault(v);
                setStory(null);
              }}
              options={faults.map((f) => ({ value: f.id, label: ar ? f.nameAr : f.nameEn }))}
            />
          </div>
        </div>
        <div className="small muted mt">{t("grows")}</div>
        <div style={{ marginTop: 6 }}>
          <Seg
            label={t("grows")}
            value={ramp}
            onChange={setRamp}
            options={[
              { value: "1", label: t("r1") },
              { value: "10", label: t("r10") },
              { value: "60", label: t("r60") },
            ]}
          />
        </div>
        <p className="small muted mt">{chosen?.backdateHours ? t("backdated", { h: chosen.backdateHours }) : t(`expect${ramp}`)}</p>
        <button className="btn mt" disabled={busy || !fault} onClick={start} data-testid="start-fault">
          ▶ {t("start")}
        </button>
        {msg && (
          <p className="small mt" role={msg.ok ? "status" : "alert"} style={{ color: msg.ok ? "var(--ok)" : "var(--crit)" }}>
            {msg.text}
          </p>
        )}
      </div>
      <div className="card" data-testid="demo-running">
        <div className="card-h">
          <h2>{t("running")}</h2>
          <button className="btn ghost sm" disabled={busy || !running?.length} onClick={() => run(() => post("/demo/heal-all"), t("healed"))} data-testid="heal-all">
            {t("healAll")}
          </button>
        </div>
        {!running?.length ? (
          <Empty icon="heart" title={t("noneRunning")} body={t("noneRunningBody")} />
        ) : (
          <div className="grid" style={{ gap: 10 }}>
            {running.map((f) => (
              <div key={f.id} className="field" style={{ background: "#fff" }} data-testid={`running-${f.asset.tag}`}>
                <div className="row between">
                  <b>{ar ? f.nameAr : f.nameEn}</b>
                  <button className="btn ghost sm" disabled={busy} onClick={() => run(() => fetch(`${API}/demo/faults/${f.id}`, { method: "DELETE" }), t("stopped"))}>
                    ■ {t("stop")}
                  </button>
                </div>
                <div className="small" style={{ color: "var(--ai)" }}>
                  {ar ? f.asset.nameAr : f.asset.nameEn} · {f.asset.tag}
                </div>
                <div className="bar" style={{ margin: "8px 0" }}>
                  <i style={{ width: `${Math.round(f.progress * 100)}%`, background: "var(--sim)" }} />
                </div>
                <div className="row between small muted">
                  <span>{t("effect", { p: Math.round(f.progress * 100), by: f.startedBy })}</span>
                  {f.alert && (
                    <button className="row" onClick={() => openAlert(f.alert!.code)}>
                      <span className="code">{f.alert.code}</span>
                      <span className={`tag ${SEVERITY_TAG[f.alert.severity]}`}>{tr(`priority.${f.alert.severity}`)}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
