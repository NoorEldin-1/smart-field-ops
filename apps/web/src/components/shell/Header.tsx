"use client";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { fetcher, PurchaseRequest, Stats } from "@/lib/api";
import { Link, usePathname } from "@/i18n/routing";
import { BrandMark, Icon } from "../ui/Icon";

const NAV = [
  { href: "/", key: "command" },
  { href: "/tickets", key: "tickets" },
  { href: "/assets", key: "assets" },
  { href: "/alerts", key: "alerts" },
  { href: "/labs", key: "labs" },
  { href: "/approvals", key: "approvals" },
  { href: "/store", key: "store" },
  { href: "/technicians", key: "technicians" },
  { href: "/settings", key: "settings" },
] as const;

export function Header({ onSearch, onAsk }: { onSearch: () => void; onAsk: () => void }) {
  const t = useTranslations("nav");
  const locale = useLocale();
  const path = usePathname();
  const params = useSearchParams();
  const { data: stats } = useSWR<Stats>("/stats/triage", fetcher, { refreshInterval: 30_000 });
  const { data: prs } = useSWR<PurchaseRequest[]>("/purchase-requests", fetcher);
  const { data: alerts } = useSWR<{ severity: string }[]>("/alerts?state=active");
  const drafts = prs?.filter((p) => p.status === "DRAFT").length ?? 0;
  const counts: Record<string, { n: number; crit?: boolean } | undefined> = {
    tickets: stats ? { n: stats.active, crit: stats.criticalOpen > 0 } : undefined,
    approvals: stats ? { n: stats.needsReview + drafts } : undefined,
    store: stats ? { n: stats.awaitingPick } : undefined,
    alerts: alerts ? { n: alerts.length, crit: alerts.some((a) => a.severity === "CRITICAL" || a.severity === "HIGH") } : undefined,
  };
  const other = locale === "ar" ? "en" : "ar";
  const query = params.toString();

  return (
    <header className="top">
      <Link href="/" className="brand" aria-label="Field-Ops">
        <BrandMark />
        <span>Field-Ops</span>
      </Link>
      <nav className="nav" aria-label={t("main")}>
        {NAV.map((n) => {
          const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
          const c = counts[n.key];
          return (
            <Link key={n.key} href={n.href} aria-current={active ? "page" : undefined}>
              <span>{t(n.key)}</span>
              {c && c.n > 0 ? <span className={`n${c.crit ? " c" : ""}`}>{c.n}</span> : null}
            </Link>
          );
        })}
      </nav>
      <div className="tools">
        <button className="pill" onClick={onSearch} aria-label={t("search")}>
          <Icon name="search" />
          <span>{t("search")}</span>
          <span className="kbd">Ctrl K</span>
        </button>
        <button className="pill" onClick={onAsk} data-testid="ask-btn" aria-label={t("ask")}>
          <Icon name="spark" />
          <span>{t("ask")}</span>
        </button>
        <Link className="pill hide-sm" href="/r/DAT" target="_blank">
          <Icon name="arrow" /> <span>{t("publicForm")}</span>
        </Link>
        <Link className="pill dark" href="/report" aria-label={t("report")}>
          <Icon name="plus" />
          <span>{t("report")}</span>
        </Link>
        <a className="round" href={`/${other}${path === "/" ? "" : path}${query ? `?${query}` : ""}`} aria-label={t("language")} lang={other}>
          <b style={{ fontSize: 12 }}>{t("languageShort")}</b>
        </a>
        <div className="avatar" title="Supervisor" aria-hidden="true">
          MS
        </div>
      </div>
    </header>
  );
}
