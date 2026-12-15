"use client";
import { DemoScenarios } from "./DemoScenarios";
import { DEFAULT_SETTINGS } from "@sfo/shared";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { AiHealth, post, SettingsResponse, Site } from "@/lib/api";
import { Icon } from "../ui/Icon";
import { SkeletonRows } from "../ui/Misc";

type Unit = "minutes" | "hours" | "units" | "fraction";
const GROUPS: { card: "slaCard" | "rulesCard" | "escalationCard"; keys: [string, Unit][] }[] = [
  {
    card: "slaCard",
    keys: [
      ["sla.CRITICAL.minutes", "minutes"],
      ["sla.HIGH.minutes", "minutes"],
      ["sla.MEDIUM.minutes", "minutes"],
      ["sla.LOW.minutes", "minutes"],
    ],
  },
  {
    card: "rulesCard",
    keys: [
      ["hold.hours", "hours"],
      ["stock.lowAt", "units"],
      ["triage.reviewBelow", "fraction"],
      ["match.acceptAt", "fraction"],
    ],
  },
  {
    card: "escalationCard",
    keys: [
      ["escalation.supervisorAt", "fraction"],
      ["escalation.managerAt", "fraction"],
    ],
  },
];
const whereKey = (k: string) => (k.startsWith("sla.") ? "sla" : k.startsWith("escalation.") ? "escalation" : k);

export function SettingsPage() {
  const t = useTranslations("settings");
  const tr = useTranslations();
  const locale = useLocale();
  const { mutate } = useSWRConfig();
  const { data, mutate: mutateSettings } = useSWR<SettingsResponse>("/settings");
  const { data: health } = useSWR<AiHealth>("/ai/health", { refreshInterval: 30_000 });
  const { data: sites } = useSWR<Site[]>("/sites");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [err, setErr] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [resetMsg, setResetMsg] = useState("");

  useEffect(() => {
    if (data) setDraft(Object.fromEntries(Object.entries(data.values).map(([k, v]) => [k, String(v)])));
  }, [data]);

  const save = async (key: string) => {
    const v = Number(draft[key]);
    const lim = data?.limits[key];
    if (draft[key] === "" || !Number.isFinite(v) || (lim && (v < lim.min || v > lim.max))) {
      setErr((e) => ({ ...e, [key]: t("invalid", { min: lim?.min ?? 0, max: lim?.max ?? 0 }) }));
      return;
    }
    if (String(data?.values[key]) === String(v)) return setErr((e) => ({ ...e, [key]: "" }));
    try {
      await post("/settings", { [key]: v }, "PATCH");
      setErr((e) => ({ ...e, [key]: "" }));
      setSaved(key);
      setTimeout(() => setSaved(""), 1800);
      mutateSettings();
    } catch (e) {
      setErr((x) => ({ ...x, [key]: (e as Error).message }));
    }
  };

  const reset = async () => {
    if (!confirm) return setConfirm(true);
    setConfirm(false);
    await post("/demo/reset");
    setResetMsg(t("resetDone"));
    mutate(() => true);
  };

  const ai = health?.ai;
  return (
    <section className="view on">
      <div className="pagehead">
        <div>
          <h1>{t("title")}</h1>
          <p className="sub">{t("sub")}</p>
        </div>
      </div>
      <div className="grid g3">
        <div className="card">
          <h2>{t("ai")}</h2>
          <div className="row mt wrap">
            <span className={`tag ${ai === "live" ? "ok" : ai === "rules" ? "warn" : health ? "crit" : ""}`} data-testid="ai-mode">
              ● {ai === "live" ? t("aiLive") : ai === "rules" ? t("aiRules") : health ? t("aiDown") : tr("common.loading")}
            </span>
            <span className="small muted">{ai === "live" ? t("aiLiveNote") : t("aiRulesNote")}</span>
          </div>
          <div className="grid mt" style={{ gap: 8 }}>
            <div className="field row between">
              <span style={{ display: "inline" }}>{t("rowTriage")}</span>
              <span className="tag">{ai === "live" ? tr("common.aiModel") : tr("common.rules")}</span>
            </div>
            <div className="field row between">
              <span style={{ display: "inline" }}>{t("rowVoice")}</span>
              <span className="tag">{health?.speech === "live" ? tr("common.aiModel") : t("typedOnly")}</span>
            </div>
            <div className="field row between">
              <span style={{ display: "inline" }}>{t("rowBriefing")}</span>
              <span className="tag">{ai === "live" ? tr("common.aiModel") : t("templates")}</span>
            </div>
          </div>
          <p className="small muted mt">{t("providerNote")}</p>
        </div>
        {GROUPS.map((g) => (
          <div key={g.card} className="card">
            <h2>{t(g.card)}</h2>
            {!data ? (
              <SkeletonRows n={3} />
            ) : (
              <div className="grid mt" style={{ gap: 8 }}>
                {g.keys.map(([k, unit]) => (
                  <div key={k}>
                    <label className="field row between" style={{ gap: 8 }}>
                      <span style={{ display: "inline" }}>{t(`k.${k.replace(/\./g, "_")}` as "k.hold_hours")}</span>
                      <span className="row" style={{ gap: 4 }}>
                        <input
                          className="input-num"
                          inputMode="decimal"
                          value={draft[k] ?? ""}
                          onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                          onBlur={() => save(k)}
                          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                          aria-describedby={`w-${k}`}
                          aria-invalid={!!err[k]}
                          data-setting={k}
                        />
                        <span className="small muted">{t(unit)}</span>
                        {saved === k && <Icon name="check" label={tr("common.saved")} />}
                      </span>
                    </label>
                    <div id={`w-${k}`} className="small muted" style={{ marginTop: 3 }}>
                      {t(`where.${whereKey(k).replace(/\./g, "_")}` as "where.sla")} · {String(DEFAULT_SETTINGS[k] ?? "")}
                    </div>
                    {err[k] && (
                      <div className="err small" role="alert">
                        {err[k]}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        <div className="card">
          <h2>{t("demo")}</h2>
          <p className="small muted mt">{t("demoNote")}</p>
          {data?.demoMode !== false && (
            <button className={`btn ${confirm ? "" : "ghost"} mt`} onClick={reset} data-testid="demo-reset">
              <Icon name="refresh" /> {confirm ? t("resetConfirm") : t("reset")}
            </button>
          )}
          {resetMsg && (
            <p className="small mt" role="status" style={{ color: "var(--ok)" }}>
              {resetMsg}
            </p>
          )}
          {data?.demoMode !== false && <DemoScenarios />}
        </div>
      </div>
      <div className="card mt">
        <div className="card-h">
          <h2>{t("qr")}</h2>
          <span className="small muted">{t("qrNote")}</span>
        </div>
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(180px,1fr))" }}>
          {(sites ?? []).map((s) => (
            <div key={s.code} className="field" style={{ textAlign: "center" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/qr/${s.code}`} alt={`QR ${s.code}`} width={140} height={140} style={{ margin: "0 auto", display: "block" }} loading="lazy" />
              <b style={{ display: "block", marginTop: 6 }}>{locale === "ar" ? s.nameAr : s.nameEn}</b>
              <div className="row mt" style={{ justifyContent: "center", gap: 6 }}>
                <a className="btn ghost sm" href={`/api/qr/${s.code}`} download={`qr-${s.code}.png`}>
                  {t("qrDownload")}
                </a>
                <a className="btn ghost sm" href={`/${locale}/r/${s.code}`} target="_blank" rel="noreferrer">
                  {t("qrOpen")}
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
