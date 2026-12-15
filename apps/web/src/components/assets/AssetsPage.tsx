"use client";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { AssetDto, PulseSummary } from "@/lib/pulse";
import { useLive } from "@/lib/useLive";
import { Dropdown } from "../ui/Dropdown";
import { Bar, Empty, SkeletonRows, useNow } from "../ui/Misc";
import { Seg } from "../ui/Seg";
import { AssetCard, mainSensor } from "./AssetCard";
import { WasteStrip } from "./WasteStrip";

type StateFilter = "all" | "CRITICAL" | "WATCH" | "NORMAL";

export function AssetsPage() {
  const t = useTranslations("assets");
  const locale = useLocale();
  const ar = locale === "ar";
  const now = useNow(1000);
  const { data: assets, error } = useSWR<AssetDto[]>("/assets");
  const { data: sum } = useSWR<PulseSummary>("/assets/summary", { refreshInterval: 10_000 });
  const [site, setSite] = useState("all");
  const [type, setType] = useState("all");
  const [state, setState] = useState<StateFilter>("all");

  // Live values per asset and signal, kept outside React state; a counter redraws the cards.
  const live = useRef(new Map<string, number[]>());
  const [, setTick] = useState(0);
  const onEvent = useCallback((type: string, payload: unknown) => {
    if (type !== "reading.batch" || !Array.isArray(payload)) return;
    for (const r of payload as { tag: string; signal: string; value: number }[]) {
      const k = `${r.tag}:${r.signal}`;
      const arr = live.current.get(k) ?? [];
      arr.push(r.value);
      if (arr.length > 60) arr.shift();
      live.current.set(k, arr);
    }
    setTick((x) => x + 1);
  }, []);
  useLive(onEvent);

  const sites = useMemo(() => {
    const m = new Map<string, string>();
    assets?.forEach((a) => m.set(a.site.code, ar ? a.site.nameAr : a.site.nameEn));
    return [...m.entries()];
  }, [assets, ar]);
  const types = useMemo(() => [...new Set(assets?.map((a) => a.type) ?? [])], [assets]);
  const scoped = (assets ?? []).filter((a) => (site === "all" || a.site.code === site) && (type === "all" || a.type === type));
  // Watch covers both early states (unusual and past a warning).
  const group = (s: string) => (s === "WARNING" ? "WATCH" : s);
  const shown = scoped.filter((a) => state === "all" || group(a.health.state) === state);
  const count = (s: string) => scoped.filter((a) => group(a.health.state) === s).length;
  const ago = sum?.lastIngestAt ? Math.max(0, Math.round((now.getTime() - Date.parse(sum.lastIngestAt)) / 1000)) : null;
  const total = sum ? sum.assets || 1 : 1;

  return (
    <section className="view on">
      <div className="pagehead">
        <div>
          <h1>{t("title")}</h1>
          <p className="sub">{t("sub")}</p>
        </div>
        <div className="row">
          <span className="tag sim">{t("simulated")}</span>
          <span className="tag ok live">
            <span className="dot" />
            {t("every5s")}
          </span>
        </div>
      </div>

      <div className="grid g5" data-testid="pulse-kpis">
        <div className="card">
          <div className="small muted">{t("kpi.assets")}</div>
          <div className="big kpi-n">{sum?.assets ?? "—"}</div>
          <div className="small muted">{t("kpi.onSites", { n: sum?.sites ?? 0 })}</div>
        </div>
        <div className="card">
          <div className="small muted">{t("kpi.sensors")}</div>
          <div className="big kpi-n" dir="ltr">
            {sum ? `${sum.reporting} / ${sum.sensors}` : "—"}
          </div>
          <div className="small muted">{sum && sum.reporting === sum.sensors ? t("kpi.allSending") : t("kpi.someSilent", { n: sum ? sum.sensors - sum.reporting : 0 })}</div>
        </div>
        <div className="card">
          <div className="small muted">{t("kpi.newest")}</div>
          <div className="big kpi-n">{ago == null ? "—" : t("kpi.secondsAgo", { n: ago })}</div>
          <div className="small muted">{ago != null && ago < 30 ? t("kpi.ingestOk") : t("kpi.ingestQuiet")}</div>
        </div>
        <div className="card">
          <div className="small muted">{t("kpi.alerts")}</div>
          <div className="big kpi-n" style={{ color: sum?.alerts.total ? "var(--crit)" : undefined }}>
            {sum?.alerts.total ?? "—"}
          </div>
          <div className="small muted">
            {sum ? t("kpi.alertSplit", { c: sum.alerts.CRITICAL + sum.alerts.HIGH, m: sum.alerts.MEDIUM, l: sum.alerts.LOW }) : ""}
          </div>
        </div>
        <div className="card">
          <div className="small muted">{t("kpi.fleet")}</div>
          <div style={{ margin: "14px 0 8px" }}>
            <Bar
              parts={[
                { pct: ((sum?.health.CRITICAL ?? 0) / total) * 100, color: "var(--crit)" },
                { pct: (((sum?.health.WATCH ?? 0) + (sum?.health.WARNING ?? 0)) / total) * 100, color: "var(--warn)" },
                { pct: ((sum?.health.NORMAL ?? 0) / total) * 100, color: "var(--ok)" },
              ]}
            />
          </div>
          <div className="small muted">{sum ? t("kpi.healthSplit", { c: sum.health.CRITICAL, w: sum.health.WATCH + (sum.health.WARNING ?? 0), n: sum.health.NORMAL }) : ""}</div>
        </div>
      </div>

      {sum && <WasteStrip waste={sum.waste} />}

      <div className="row mt wrap">
        <Dropdown pill label={t("filterSite")} value={site} onChange={setSite} options={[{ value: "all", label: t("allSites") }, ...sites.map(([v, l]) => ({ value: v, label: l }))]} />
        <Dropdown pill label={t("filterType")} value={type} onChange={setType} options={[{ value: "all", label: t("allTypes") }, ...types.map((v) => ({ value: v, label: t(`type.${v}`) }))]} />
        <Seg
          label={t("filterState")}
          value={state}
          onChange={setState}
          options={[
            { value: "all", label: t("allN", { n: scoped.length }) },
            { value: "CRITICAL", label: t("criticalN", { n: count("CRITICAL") }) },
            { value: "WATCH", label: t("watchN", { n: count("WATCH") }) },
            { value: "NORMAL", label: t("normalN", { n: count("NORMAL") }) },
          ]}
        />
      </div>

      {error ? (
        <Empty icon="warn" title={t("loadError")} />
      ) : !assets ? (
        <SkeletonRows n={4} />
      ) : shown.length === 0 ? (
        <Empty icon="heart" title={t("noneMatch")} />
      ) : (
        <div className="grid g4 mt">
          {shown.map((a) => (
            <AssetCard key={a.tag} asset={a} live={live.current.get(`${a.tag}:${mainSensor(a).signal}`) ?? []} />
          ))}
        </div>
      )}
    </section>
  );
}
