"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { durationParts, minutesBetween } from "@/lib/format";
import { sparkPath } from "../iso/engine";
import { Icon, IconName } from "./Icon";

/** Re-renders every `ms` so countdowns stay live. */
export function useNow(ms = 15_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export function useDuration() {
  const t = useTranslations("time");
  return (min: number) => {
    const { key, values } = durationParts(min);
    return t(key, values);
  };
}

/** "21m left", "4 min overdue", "Responded in time". */
export function SlaText({ slaDueAt, respondedAt, status }: { slaDueAt: string; respondedAt: string | null; status: string }) {
  const t = useTranslations("time");
  const dur = useDuration();
  const now = useNow();
  if (respondedAt) {
    const ok = new Date(respondedAt) <= new Date(slaDueAt);
    return <span style={{ color: ok ? "var(--ok)" : "var(--crit)" }}>{status === "RESOLVED" ? t("done") : t(ok ? "onTime" : "late")}</span>;
  }
  const left = minutesBetween(now, slaDueAt);
  return left >= 0 ? (
    <span style={{ color: left < 10 ? "var(--crit)" : "var(--ink)" }}>
      <Icon name="clock" /> {t("left", { time: dur(left) })}
    </span>
  ) : (
    <span style={{ color: "var(--crit)", fontWeight: 600 }}>
      <Icon name="clock" /> {t("overdue", { time: dur(-left) })}
    </span>
  );
}

export function Spark({ seed, color = "#1D231F", height = 50 }: { seed: number; color?: string; height?: number }) {
  const { d, last } = sparkPath(seed);
  return (
    <svg className="spark" viewBox="0 0 240 50" style={{ width: "100%", height }} aria-hidden="true">
      <path d={`${d} L240 50 L0 50z`} fill={color} opacity=".08" />
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" />
      <circle cx={last[0]} cy={last[1]} r="3" fill={color} />
    </svg>
  );
}

export function Bar({ parts }: { parts: { pct: number; color: string }[] }) {
  return (
    <div className="bar">
      {parts.map((p, i) => (
        <i key={i} style={{ width: `${Math.max(0, Math.min(100, p.pct))}%`, background: p.color }} />
      ))}
    </div>
  );
}

export function Empty({ icon = "spark", title, body, action }: { icon?: IconName; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="empty">
      <span className="ic">
        <Icon name={icon} />
      </span>
      <b>{title}</b>
      {body && <span>{body}</span>}
      {action}
    </div>
  );
}

export function SkeletonRows({ n = 5 }: { n?: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="sk-row" aria-hidden="true">
          <div className="skel" style={{ width: 48, height: 48, borderRadius: 12 }} />
          <div style={{ flex: 1, display: "grid", gap: 8 }}>
            <div className="skel" style={{ height: 12, width: "38%" }} />
            <div className="skel" style={{ height: 14, width: "72%" }} />
            <div className="skel" style={{ height: 10, width: "46%" }} />
          </div>
          <div className="skel" style={{ width: 90, height: 12 }} />
        </div>
      ))}
    </>
  );
}

/** Counts up once on first render (reference "premium layer"). */
export function CountUp({ value, decimals = 0, suffix }: { value: number; decimals?: number; suffix?: React.ReactNode }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setV(value);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 900);
      setV(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <>
      {v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </>
  );
}

/** AI text that writes itself, word by word (once per text). */
export function TypeIn({ text, ms = 1600 }: { text: string; ms?: number }) {
  const [n, setN] = useState(0);
  const words = text.split(/(\s+)/);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setN(words.length);
      return;
    }
    setN(0);
    const per = Math.max(12, ms / words.length);
    const id = setInterval(() => setN((x) => (x + 2 >= words.length ? (clearInterval(id), words.length) : x + 2)), per);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return <span className={n < words.length ? "typing" : undefined}>{words.slice(0, n).join("")}</span>;
}
