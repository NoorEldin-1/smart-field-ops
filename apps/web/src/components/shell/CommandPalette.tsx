"use client";
import type { TicketDto } from "@sfo/shared";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { fetcher, Site } from "@/lib/api";
import { TRADE_ICON } from "@/lib/format";
import { useRouter } from "@/i18n/routing";
import { Icon, IconName } from "../ui/Icon";

interface Item {
  icon: IconName;
  text: string;
  sub?: string;
  run: () => void;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const { data: tickets } = useSWR<TicketDto[]>(open ? "/tickets" : null, fetcher);
  const { data: sites } = useSWR<Site[]>(open ? "/sites" : null, fetcher);

  useEffect(() => {
    if (open) {
      setQ("");
      setSel(0);
      setTimeout(() => input.current?.focus(), 10);
    }
  }, [open]);

  const groups = useMemo(() => {
    const m = (s: string) => !q.trim() || s.toLowerCase().includes(q.trim().toLowerCase());
    const title = (x: { titleEn: string; titleAr: string }) => (locale === "ar" ? x.titleAr : x.titleEn);
    const pages: [string, string][] = [
      ["/", "nav.command"], ["/tickets", "nav.tickets"], ["/approvals", "nav.approvals"], ["/store", "nav.store"],
      ["/technicians", "nav.technicians"], ["/settings", "nav.settings"], ["/report", "nav.report"],
    ];
    return [
      {
        name: t("cmdk.tickets"),
        items: (tickets ?? [])
          .filter((x) => m(`${x.code} ${x.titleEn} ${x.titleAr} ${x.site.nameEn} ${x.site.nameAr}`))
          .slice(0, 6)
          .map<Item>((x) => ({ icon: TRADE_ICON[x.category], text: title(x), sub: x.code, run: () => router.push(`/tickets?ticket=${x.code}`) })),
      },
      {
        name: t("cmdk.sites"),
        items: (sites ?? [])
          .filter((s) => m(`${s.code} ${s.nameEn} ${s.nameAr}`))
          .slice(0, 5)
          .map<Item>((s) => ({ icon: "pin", text: locale === "ar" ? s.nameAr : s.nameEn, sub: s.code, run: () => router.push(`/tickets?site=${s.code}`) })),
      },
      {
        name: t("cmdk.pages"),
        items: pages.filter(([, k]) => m(t(k))).map<Item>(([href, k]) => ({ icon: "arrow", text: t(k), run: () => router.push(href) })),
      },
    ].filter((g) => g.items.length);
  }, [q, tickets, sites, locale, t, router]);

  const flat = groups.flatMap((g) => g.items);
  const run = (i: number) => {
    const it = flat[i];
    if (it) {
      onClose();
      it.run();
    }
  };

  if (!open) return null;
  let k = -1;
  return (
    <div
      className="cmdk-wrap on"
      role="dialog"
      aria-label={t("cmdk.label")}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
        if (e.key === "ArrowDown") (e.preventDefault(), setSel((s) => Math.min(flat.length - 1, s + 1)));
        if (e.key === "ArrowUp") (e.preventDefault(), setSel((s) => Math.max(0, s - 1)));
        if (e.key === "Enter") run(sel);
      }}
    >
      <div className="cmdk">
        <div className="cmdk-in">
          <Icon name="search" />
          <input ref={input} value={q} onChange={(e) => (setQ(e.target.value), setSel(0))} placeholder={t("cmdk.placeholder")} aria-label={t("cmdk.placeholder")} />
          <span className="kbd">Esc</span>
        </div>
        <div className="cmdk-list" role="listbox">
          {flat.length === 0 ? (
            <div className="empty">
              <b>{t("cmdk.nothing")}</b>
              <span>{t("cmdk.nothingHint")}</span>
            </div>
          ) : (
            groups.map((g) => (
              <div key={g.name}>
                <div className="cmdk-g">{g.name}</div>
                {g.items.map((it) => {
                  k++;
                  const idx = k;
                  return (
                    <button key={idx} className="cmdk-i" role="option" aria-selected={idx === sel} onMouseEnter={() => setSel(idx)} onClick={() => run(idx)}>
                      <Icon name={it.icon} />
                      <span>{it.text}</span>
                      {it.sub && <span className="sub2 code">{it.sub}</span>}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
