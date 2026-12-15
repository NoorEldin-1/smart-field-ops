"use client";
import type { TicketDto } from "@sfo/shared";
import { useLocale } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { HERO_ORIGIN, heroParts, P, SITE_SPOTS } from "../iso/engine";

interface Pin {
  site: string;
  x: number;
  y: number;
  z: number;
  cls: "crit" | "warn" | "ai";
  text: string;
  code: string;
}

/** Isometric campus with one pin per site that has active tickets. */
export function Hero({ tickets, onOpen, children }: { tickets: TicketDto[]; onOpen: (code: string) => void; children: React.ReactNode }) {
  const locale = useLocale();
  const svg = useRef<SVGSVGElement>(null);
  const [box, setBox] = useState({ sc: 1, dx: 0, dy: 0 });
  const [intro, setIntro] = useState(true);
  const parts = useMemo(() => heroParts(), []);

  useEffect(() => {
    const t = setTimeout(() => setIntro(false), 3200);
    const el = svg.current;
    if (!el) return () => clearTimeout(t);
    const place = () => {
      const b = el.getBoundingClientRect();
      const sc = Math.min(b.width / 1200, b.height / 640);
      setBox({ sc, dx: (b.width - 1200 * sc) / 2, dy: (b.height - 640 * sc) / 2 });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => {
      clearTimeout(t);
      ro.disconnect();
    };
  }, []);

  const pins: Pin[] = useMemo(() => {
    const bySite = new Map<string, TicketDto[]>();
    for (const t of tickets) bySite.set(t.site.code, [...(bySite.get(t.site.code) ?? []), t]);
    return [...bySite.entries()]
      .filter(([code]) => SITE_SPOTS[code])
      .map(([code, list]) => {
        const top = list[0];
        const crit = list.some((t) => t.priority === "CRITICAL");
        const review = list.some((t) => t.needsReview);
        const title = locale === "ar" ? top.titleAr : top.titleEn;
        const more = list.length > 1 ? ` +${list.length - 1}` : "";
        return { site: code, ...SITE_SPOTS[code], cls: crit ? "crit" : review ? "ai" : "warn", text: `${title}${more}`, code: top.code };
      });
  }, [tickets, locale]);

  return (
    <div className={`hero${intro ? " intro" : ""}`}>
      <svg ref={svg} className="scene" viewBox="0 0 1200 640" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        {parts.map((g, i) => (
          <g key={i} className="rise" style={{ ["--i" as string]: i }} dangerouslySetInnerHTML={{ __html: g }} />
        ))}
      </svg>
      <div>
        {pins.map((p, i) => {
          const [px, py] = P(HERO_ORIGIN[0], HERO_ORIGIN[1], p.x, p.y, p.z);
          const col = p.cls === "crit" ? "var(--crit)" : p.cls === "warn" ? "var(--warn)" : "var(--ai)";
          return (
            <button
              key={p.site}
              type="button"
              className="pin"
              style={{ ["--i" as string]: i, left: box.dx + px * box.sc, top: box.dy + py * box.sc, border: 0, background: "none", padding: 0 }}
              onClick={() => onOpen(p.code)}
              aria-label={`${p.code} · ${p.text}`}
            >
              <div className={`lbl ${p.cls}`}>{p.text}</div>
              <div className="stem" />
              <div className="head" style={{ background: col }} />
            </button>
          );
        })}
      </div>
      {children}
    </div>
  );
}
