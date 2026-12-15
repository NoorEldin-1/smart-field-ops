"use client";
import { useEffect } from "react";
import { useSWRConfig } from "swr";
import { API } from "./api";

const KEYS: Record<string, string[]> = {
  "ticket.created": ["/tickets", "/stats", "/briefing", "/store", "/technicians", "/dispatch", "/purchase-requests"],
  "ticket.updated": ["/tickets", "/stats", "/briefing", "/store", "/technicians", "/dispatch", "/purchase-requests"],
  "stock.changed": ["/store", "/purchase-requests", "/briefing", "/stats"],
  "alert.opened": ["/alerts", "/assets", "/briefing"],
  "alert.updated": ["/alerts", "/assets", "/briefing", "/tickets"],
  "asset.updated": ["/assets"],
  // Readings arrive every 5 s; pages that draw them listen through onEvent, nothing is refetched.
  "reading.batch": [],
};

/** One EventSource per page; revalidates SWR keys by event type, reconnects with backoff. */
export function useLive(onEvent?: (type: string, payload: unknown) => void) {
  const { mutate } = useSWRConfig();
  useEffect(() => {
    let es: EventSource | null = null;
    let retry = 1000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    const connect = () => {
      es = new EventSource(`${API}/events`);
      es.onopen = () => (retry = 1000);
      const handler = (ev: MessageEvent) => {
        try {
          const data = JSON.parse(ev.data) as { type: string; payload: unknown };
          const prefixes = KEYS[data.type] ?? [];
          mutate((key) => typeof key === "string" && prefixes.some((p) => key.startsWith(p)));
          onEvent?.(data.type, data.payload);
        } catch {}
      };
      for (const type of Object.keys(KEYS)) es.addEventListener(type, handler as EventListener);
      es.onerror = () => {
        es?.close();
        if (closed) return;
        timer = setTimeout(connect, retry);
        retry = Math.min(retry * 2, 30_000);
      };
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(timer);
      es?.close();
    };
  }, [mutate, onEvent]);
}
