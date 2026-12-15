"use client";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useSWRConfig } from "swr";
import { post } from "@/lib/api";
import { Icon } from "../ui/Icon";
import { SourceBadge } from "../ui/Tags";

interface Answer {
  text: string;
  source: "ai" | "rules";
  calls: { tool: string; args: Record<string, string> }[];
  actions: { id: string; name: string; summaryEn: string; summaryAr: string }[];
  suggestions: string[];
}

type Msg =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; answer?: Answer; done?: Record<string, string> }
  | { role: "error"; text: string };

/** Ask Field-Ops: questions over tickets, stock, machines. Actions run only after a click. */
export function Copilot({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations("copilot");
  const tr = useTranslations();
  const locale = useLocale();
  const ar = locale === "ar";
  const { mutate } = useSWRConfig();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => input.current?.focus(), 50);
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [open, onClose]);
  // Braces matter: newer browsers return a Promise from scrollTo, and React would call it as a cleanup.
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [msgs]);

  const ask = async (text: string) => {
    const message = text.trim();
    if (!message || busy) return;
    setQ("");
    const history = msgs.filter((m) => m.role !== "error").slice(-6).map((m) => ({ role: m.role as "user" | "assistant", text: m.text }));
    setMsgs((m) => [...m, { role: "user", text: message }]);
    setBusy(true);
    try {
      const by = localStorage.getItem("sfo.name") ?? undefined;
      const a = await post<Answer>("/copilot", { message, history, lang: locale, by });
      setMsgs((m) => [...m, { role: "assistant", text: a.text, answer: a }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "error", text: (e as Error).message }]);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (i: number, id: string) => {
    try {
      const by = localStorage.getItem("sfo.name") || tr("common.supervisor");
      const r = await post<{ name: string; code: string; technician?: string }>(`/copilot/confirm/${id}`, { by });
      setMsgs((m) => m.map((x, j) => (j === i && x.role === "assistant" ? { ...x, done: { ...x.done, [id]: r.name === "reassign_ticket" ? t("reassigned", { code: r.code, tech: r.technician ?? "" }) : t("drafted", { code: r.code }) } } : x)));
      void mutate((k) => typeof k === "string" && ["/tickets", "/purchase-requests", "/technicians", "/briefing"].some((p) => k.startsWith(p)));
    } catch (e) {
      setMsgs((m) => [...m, { role: "error", text: (e as Error).message }]);
    }
  };

  const starters = [t("s1"), t("s2"), t("s3")];
  return (
    <>
      <div className={`scrim${open ? " on" : ""}`} onClick={onClose} aria-hidden="true" />
      <aside className={`copilot${open ? " on" : ""}`} role="dialog" aria-modal="true" aria-label={t("title")} aria-hidden={!open} data-testid="copilot">
        <div className="row between" style={{ padding: "16px 18px", borderBottom: "1px solid var(--line)" }}>
          <div className="row">
            <span className="mark" style={{ width: 26, height: 26 }}>
              ✦
            </span>
            <b>{t("title")}</b>
          </div>
          <button className="round" onClick={onClose} aria-label={tr("common.close")}>
            <Icon name="x" />
          </button>
        </div>
        <div ref={list} style={{ flex: 1, overflow: "auto", padding: 16, display: "grid", gap: 10, alignContent: "start" }} aria-live="polite">
          {msgs.length === 0 && (
            <>
              <p className="small muted">{t("intro")}</p>
              <div className="chips">
                {starters.map((s) => (
                  <button key={s} className="chip" onClick={() => ask(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </>
          )}
          {msgs.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="msg me">
                {m.text}
              </div>
            ) : m.role === "error" ? (
              <div key={i} className="msg bot" role="alert" style={{ color: "var(--crit)" }}>
                {m.text}
              </div>
            ) : (
              <div key={i} style={{ display: "grid", gap: 6 }}>
                {m.answer && m.answer.calls.length > 0 && (
                  <div className="toolrun" dir="ltr">
                    ✦ {t("ran")} {m.answer.calls.map((c) => `${c.tool}(${Object.values(c.args).join(", ")})`).join(" · ")}
                  </div>
                )}
                <div className="msg bot" data-testid="copilot-answer">
                  {m.text}
                  {m.answer && (
                    <div style={{ marginTop: 6 }}>
                      <SourceBadge source={m.answer.source} />
                    </div>
                  )}
                </div>
                {m.answer?.actions.map((a) =>
                  m.done?.[a.id] ? (
                    <div key={a.id} className="small" style={{ color: "var(--ok)" }}>
                      ✓ {m.done[a.id]}
                    </div>
                  ) : (
                    <button key={a.id} className="chip" style={{ justifySelf: "start" }} onClick={() => confirm(i, a.id)} data-testid="copilot-confirm">
                      {t("confirm")}: {ar ? a.summaryAr : a.summaryEn}
                    </button>
                  ),
                )}
                {i === msgs.length - 1 && m.answer && m.answer.suggestions.length > 0 && (
                  <div className="chips">
                    {m.answer.suggestions.map((s) => (
                      <button key={s} className="chip" onClick={() => ask(s)}>
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ),
          )}
          {busy && <div className="toolrun">✦ {t("thinking")}</div>}
        </div>
        <form
          style={{ padding: 14, borderTop: "1px solid var(--line)" }}
          onSubmit={(e) => {
            e.preventDefault();
            void ask(q);
          }}
        >
          <div className="rec" style={{ margin: 0 }}>
            <input ref={input} className="bare" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("placeholder")} maxLength={1000} aria-label={t("placeholder")} data-testid="copilot-input" style={{ flex: 1 }} />
            <button className="btn sm" disabled={busy || !q.trim()}>
              {t("ask")}
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}
