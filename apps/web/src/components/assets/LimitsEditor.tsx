"use client";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useSWRConfig } from "swr";
import { post } from "@/lib/api";
import type { Limits, SensorDto } from "@/lib/pulse";

const KEYS = ["warnLow", "warnHigh", "critLow", "critHigh"] as const;
type Key = (typeof KEYS)[number];

const toForm = (l: Limits) => Object.fromEntries(KEYS.map((k) => [k, l[k] == null ? "" : String(l[k])])) as Record<Key, string>;

export function LimitsEditor({ sensor, tag }: { sensor: SensorDto; tag: string }) {
  const t = useTranslations("assets.limits");
  const ar = useLocale() === "ar";
  const { mutate } = useSWRConfig();
  const [form, setForm] = useState(toForm(sensor.limits));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setForm(toForm(sensor.limits));
    setMsg(null);
  }, [sensor.id, sensor.limits]);

  const send = async (body: object) => {
    setBusy(true);
    setMsg(null);
    try {
      await post(`/sensors/${sensor.id}/limits`, body, "PATCH");
      await mutate((k) => typeof k === "string" && k.startsWith(`/assets`));
      setMsg({ ok: true, text: t("saved") });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    const body: Record<string, number | null> = {};
    for (const k of KEYS) {
      const v = form[k].trim();
      if (v !== "" && !Number.isFinite(Number(v))) return setMsg({ ok: false, text: t("notNumber") });
      body[k] = v === "" ? null : Number(v);
    }
    void send(body);
  };
  const dirty = KEYS.some((k) => form[k] !== toForm(sensor.limits)[k]);

  return (
    <div className="card" data-testid="limits-editor" data-tag={tag}>
      <div className="card-h">
        <h2>{t("title", { name: ar ? sensor.nameAr : sensor.nameEn })}</h2>
        <span className="tag">{sensor.unit}</span>
      </div>
      <div className="grid g2" style={{ gap: 10 }}>
        {KEYS.map((k) => (
          <label className="field" key={k}>
            <span>{t(k)}</span>
            <input inputMode="decimal" dir="ltr" value={form[k]} placeholder={t("noLimit")} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
          </label>
        ))}
      </div>
      <p className="small muted mt">{t("note", { min: sensor.min.toFixed(sensor.decimals), max: sensor.max.toFixed(sensor.decimals), unit: sensor.unit })}</p>
      {msg && (
        <p className="small mt" role={msg.ok ? "status" : "alert"} style={{ color: msg.ok ? "var(--ok)" : "var(--crit)" }}>
          {msg.text}
        </p>
      )}
      <div className="row mt">
        <button className="btn sm" disabled={busy || !dirty} onClick={save}>
          {t("save")}
        </button>
        <button className="btn ghost sm" disabled={busy || !dirty} onClick={() => setForm(toForm(sensor.limits))}>
          {t("cancel")}
        </button>
        <button className="btn ghost sm" style={{ marginInlineStart: "auto" }} disabled={busy} onClick={() => send({ reset: true })}>
          {t("defaults")}
        </button>
      </div>
    </div>
  );
}
