"use client";
import type { Priority } from "@sfo/shared";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLive } from "@/lib/useLive";
import { SEVERITY_TAG } from "@/lib/pulse";
import { useOpenAlert } from "./AlertDrawer";

interface Opened {
  code: string;
  severity: Priority;
  kind: string;
  tag: string;
  titleEn: string;
  titleAr: string;
}

const ALARM_MAX_MS = 2 * 60_000;
const LOUD: Priority[] = ["CRITICAL", "HIGH"];

export function NotifyButton() {
  const t = useTranslations("alerts.notify");
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");
  useEffect(() => setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission), []);
  if (perm === "unsupported") return null;
  if (perm === "granted") return <span className="tag ok">{t("on")}</span>;
  return (
    <button className="pill" disabled={perm === "denied"} onClick={async () => setPerm(await Notification.requestPermission())}>
      🔔 {perm === "denied" ? t("blocked") : t("turnOn")}
    </button>
  );
}

/** On every screen: a toast for each new alert, a desktop notification, and an alarm for HIGH and CRITICAL. */
export function AlertWatcher() {
  const t = useTranslations("alerts.toast");
  const tr = useTranslations();
  const ar = useLocale() === "ar";
  const openAlert = useOpenAlert();
  const [toast, setToast] = useState<Opened | null>(null);
  const [ringing, setRinging] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const stopTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const stop = useCallback(() => {
    audio.current?.pause();
    if (audio.current) audio.current.currentTime = 0;
    clearTimeout(stopTimer.current);
    setRinging(false);
  }, []);

  const onEvent = useCallback(
    (type: string, payload: unknown) => {
      if (type !== "alert.opened") return;
      const a = payload as Opened;
      setToast(a);
      const title = ar ? a.titleAr : a.titleEn;
      if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
        try {
          new Notification(`${a.code} · ${a.tag}`, { body: title, tag: a.code });
        } catch {
          // Some browsers only allow notifications from a service worker.
        }
      }
      if (LOUD.includes(a.severity)) {
        audio.current ??= Object.assign(new Audio("/sounds/alarm.wav"), { loop: true });
        audio.current.play().then(
          () => setRinging(true),
          () => setRinging(false), // Autoplay blocked until the user interacts with the page.
        );
        clearTimeout(stopTimer.current);
        stopTimer.current = setTimeout(stop, ALARM_MAX_MS);
      }
    },
    [ar, stop],
  );
  useLive(onEvent);
  useEffect(() => () => stop(), [stop]);

  return (
    <div className={`toast${toast ? " on" : ""}`} role="alert" aria-hidden={!toast} data-testid="alert-toast">
      {toast && (
        <>
          <div className="row between">
            <div className="row wrap">
              <span style={{ color: "var(--crit)" }}>🔔</span>
              <b>{t("title")}</b>
              <span className={`tag ${SEVERITY_TAG[toast.severity]}`}>{tr(`priority.${toast.severity}`)}</span>
              <span className="code muted">{toast.code}</span>
            </div>
            <button
              aria-label={tr("common.close")}
              onClick={() => {
                stop();
                setToast(null);
              }}
            >
              ✕
            </button>
          </div>
          <h3 style={{ marginTop: 8, fontSize: 15 }}>{ar ? toast.titleAr : toast.titleEn}</h3>
          <div className="small muted">{toast.tag}</div>
          <div className="row mt">
            <button
              className="btn sm"
              onClick={() => {
                stop();
                openAlert(toast.code);
                setToast(null);
              }}
            >
              {t("open")}
            </button>
            {ringing && (
              <button className="btn ghost sm" onClick={stop}>
                {t("mute")}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
