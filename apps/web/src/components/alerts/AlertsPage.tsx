"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { post, SettingsResponse } from "@/lib/api";
import { AlertCardDto, SEVERITY_EDGE, SEVERITY_TAG, wasteSar } from "@/lib/pulse";
import { Empty, SkeletonRows, useDuration, useNow } from "../ui/Misc";
import { Seg } from "../ui/Seg";
import { useOpenAlert } from "./AlertDrawer";
import { NotifyButton } from "./AlertWatcher";

type Level = "ADVISORY" | "ASSISTED" | "AUTOPILOT";

export function AutonomySwitch() {
  const t = useTranslations("alerts.autonomy");
  const { data, mutate } = useSWR<SettingsResponse>("/settings");
  const { mutate: all } = useSWRConfig();
  const [err, setErr] = useState<string | null>(null);
  const level = (data?.values["autonomy.level"] as Level) ?? "ASSISTED";
  const set = async (v: Level) => {
    setErr(null);
    try {
      await post("/settings/autonomy", { level: v }, "PATCH");
      await mutate();
      await all((k) => typeof k === "string" && k.startsWith("/alerts"));
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <div className="card" style={{ padding: "12px 16px" }} data-testid="autonomy">
      <div className="row between wrap">
        <div className="row">
          <b>{t("title")}</b>
          <Seg
            label={t("title")}
            value={level}
            onChange={set}
            options={(["ADVISORY", "ASSISTED", "AUTOPILOT"] as Level[]).map((v) => ({ value: v, label: t(v) }))}
          />
        </div>
        <span className="small muted">{err ?? t(`${level}_hint`)}</span>
      </div>
    </div>
  );
}

export function AlertCard({ a, tariffs }: { a: AlertCardDto; tariffs?: { kwh: number; m3: number } }) {
  const t = useTranslations("alerts");
  const tr = useTranslations();
  const ar = useLocale() === "ar";
  const open = useOpenAlert();
  const dur = useDuration();
  const now = useNow(15_000);
  const sar = a.kind === "WASTE" ? wasteSar(a.facts, tariffs) : null;
  const status = a.ticket ? t("cardState.ticketed", { code: a.ticket.code }) : a.prepared && a.kind !== "SENSOR" ? t("cardState.waiting") : t(`state.${a.state}`);
  const statusTag = a.ticket ? "ok" : a.prepared ? "warn" : "";
  const minutes = Math.max(0, Math.round((now.getTime() - Date.parse(a.openedAt)) / 60_000));
  return (
    <button
      className="card alert-card"
      style={{ borderInlineStart: `4px solid ${SEVERITY_EDGE[a.severity]}`, textAlign: "start", cursor: "pointer" }}
      onClick={() => open(a.code)}
      data-testid={`alert-${a.code}`}
      data-severity={a.severity}
      data-tag={a.asset.tag}
    >
      <div className="row between">
        <div className="row wrap">
          <span className={`tag ${SEVERITY_TAG[a.severity]}`}>{tr(`priority.${a.severity}`)}</span>
          <span className={`tag ${statusTag}`}>{status}</span>
        </div>
        <span className="code muted">{a.code}</span>
      </div>
      <h3 style={{ marginTop: 8, fontSize: 15 }}>{ar ? a.titleAr : a.titleEn}</h3>
      <div className="small muted">
        {ar ? a.asset.nameAr : a.asset.nameEn} · {a.asset.tag} · {ar ? a.site.nameAr : a.site.nameEn}
      </div>
      <div className="row between small muted mt">
        <span>{t("cardMeta", { ago: dur(minutes), kind: t(`kind.${a.kind}`), n: a.timesSeen })}</span>
      </div>
      {sar != null && (
        <div className="small" style={{ color: "#8A5E1A", fontWeight: 600, marginTop: 4 }}>
          {t("sarMonth", { n: sar.toLocaleString("en-US") })}
        </div>
      )}
    </button>
  );
}

export function AlertsPage() {
  const t = useTranslations("alerts");
  const [scope, setScope] = useState<"active" | "closed">("active");
  const [kind, setKind] = useState<"all" | "MACHINE" | "WASTE" | "SENSOR">("all");
  const { data: active } = useSWR<AlertCardDto[]>("/alerts?state=active");
  const { data: closed } = useSWR<AlertCardDto[]>("/alerts?state=CLEARED,DISMISSED,RESOLVED");
  const { data: settings } = useSWR<SettingsResponse>("/settings");
  const tariffs = settings ? { kwh: Number(settings.values["tariff.kwh"]), m3: Number(settings.values["tariff.m3"]) } : undefined;
  const list = (scope === "active" ? active : closed)?.filter((a) => kind === "all" || a.kind === kind);

  return (
    <section className="view on">
      <div className="pagehead">
        <div>
          <h1>{t("title")}</h1>
          <p className="sub">{t("sub")}</p>
        </div>
        <div className="row">
          <NotifyButton />
        </div>
      </div>
      <AutonomySwitch />
      <div className="row mt wrap">
        <Seg
          label={t("scope")}
          value={scope}
          onChange={setScope}
          options={[
            { value: "active", label: t("activeN", { n: active?.length ?? 0 }) },
            { value: "closed", label: t("closedN", { n: closed?.length ?? 0 }) },
          ]}
        />
        <Seg
          label={t("kindFilter")}
          value={kind}
          onChange={setKind}
          options={[
            { value: "all", label: t("all") },
            { value: "MACHINE", label: t("kind.MACHINE") },
            { value: "WASTE", label: t("kind.WASTE") },
            { value: "SENSOR", label: t("kind.SENSOR") },
          ]}
        />
      </div>
      {!list ? (
        <SkeletonRows n={3} />
      ) : list.length === 0 ? (
        <Empty icon="bell" title={scope === "active" ? t("noneActive") : t("noneClosed")} body={scope === "active" ? t("noneActiveBody") : undefined} />
      ) : (
        <div className="grid g3 mt">
          {list.map((a) => (
            <AlertCard key={a.code} a={a} tariffs={tariffs} />
          ))}
        </div>
      )}
    </section>
  );
}
