"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { useRouter } from "@/i18n/routing";
import { post } from "@/lib/api";

interface Catalog {
  scenarios: { id: string; nameEn: string; nameAr: string; kind: "report" | "story" }[];
}

/** The six demo scenarios; each one opens the screen that shows it. */
export function DemoScenarios() {
  const t = useTranslations("settings");
  const ar = useLocale() === "ar";
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const { data } = useSWR<Catalog>("/demo/catalog");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!data?.scenarios) return null;
  const run = async (id: string) => {
    setBusy(id);
    setErr(null);
    try {
      const r = await post<{ open: string }>(`/demo/scenario/${id}`);
      await mutate(() => true);
      router.push(r.open);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="mt" data-testid="demo-scenarios">
      <div className="small muted">{t("scenarios")}</div>
      <div className="chips mt">
        {data.scenarios.map((s) => (
          <button key={s.id} className="chip story" disabled={!!busy} onClick={() => run(s.id)} data-testid={`scenario-${s.id}`}>
            {busy === s.id ? "…" : s.kind === "report" ? "🗣 " : "♥ "}
            {ar ? s.nameAr : s.nameEn}
          </button>
        ))}
      </div>
      {err && (
        <p className="small mt" role="alert" style={{ color: "var(--crit)" }}>
          {err}
        </p>
      )}
    </div>
  );
}
