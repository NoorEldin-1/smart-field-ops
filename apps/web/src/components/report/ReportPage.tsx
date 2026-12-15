"use client";
import { REPORT_LANGUAGES, TicketDto } from "@sfo/shared";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { post, Site } from "@/lib/api";
import { seconds } from "@/lib/format";
import { fmtSecs, svgToPngFile, useRecorder, Wave } from "@/lib/media";
import { Icon } from "../ui/Icon";
import { PriorityTag, SourceBadge, TradeTag } from "../ui/Tags";
import { useOpenTicket } from "../tickets/TicketDrawer";
import { Dropdown } from "../ui/Dropdown";
import { DEMO_CASES } from "./demoCases";

type Result = TicketDto & { steps: { name: string; ms: number }[] };
const STEP_KEYS = ["intake", "transcription", "triage", "rules"] as const;
const STEP_LABEL = { intake: "stepIntake", transcription: "stepTranscription", triage: "stepTriage", rules: "stepRules" } as const;

export function ReportPage() {
  const t = useTranslations("report");
  const tr = useTranslations();
  const locale = useLocale();
  const open = useOpenTicket();
  const { data: sites } = useSWR<Site[]>("/sites");
  const [demo, setDemo] = useState<string>("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [language, setLanguage] = useState("auto");
  const [site, setSite] = useState("DAT");
  const [area, setArea] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [running, setRunning] = useState(-1);
  const rec = useRecorder();
  const photoIn = useRef<HTMLInputElement>(null);
  const audioIn = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!photo) return setPreview(null);
    const u = URL.createObjectURL(photo);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);

  const loadDemo = async (id: string) => {
    const c = DEMO_CASES.find((x) => x.id === id)!;
    setDemo(id);
    setText(c.text);
    setLanguage(c.language);
    setSite(c.site);
    setArea(c.area);
    setName(c.name);
    setResult(null);
    setRunning(-1);
    rec.reset();
    setPhoto(await svgToPngFile(c.svg, `demo-${id}.png`));
  };

  const send = async () => {
    if (!photo && !text.trim() && !rec.file) return setErr(t("needSomething"));
    setErr("");
    setBusy(true);
    setResult(null);
    setRunning(0);
    const tick = setInterval(() => setRunning((r) => Math.min(r + 1, 2)), 900);
    try {
      const fd = new FormData();
      fd.set("site", site);
      fd.set("text", text);
      fd.set("language", language);
      if (name) fd.set("name", name);
      if (area) fd.set("area", area);
      if (photo) fd.set("photo", photo);
      if (rec.file) fd.set("audio", rec.file);
      const r = await post<Result>("/reports", fd);
      setResult(r);
      setRunning(4);
    } catch (e) {
      setErr((e as Error).message);
      setRunning(-1);
    } finally {
      clearInterval(tick);
      setBusy(false);
    }
  };

  const stepMs = (k: string) => result?.steps.find((s) => s.name === k)?.ms;
  const total = result ? result.steps.reduce((s, x) => s + x.ms, 0) : 0;
  const siteObj = sites?.find((s) => s.code === site);

  return (
    <section className="view on">
      <div className="pagehead">
        <div>
          <h1>{t("title")}</h1>
          <p className="sub">{t("sub")}</p>
        </div>
        <div className="chips" role="group" aria-label={t("demo")}>
          {DEMO_CASES.map((c) => (
            <button key={c.id} className={`chip${demo === c.id ? " on" : ""}`} onClick={() => loadDemo(c.id)}>
              {t(c.id === "ur" ? "demoUr" : c.id === "tl" ? "demoTl" : "demoAr")} · <span className="muted">{tr(`langName.${c.language}` as "langName.ar")}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="row" style={{ alignItems: "flex-start", gap: 28, flexWrap: "wrap" }}>
        <div className="phone">
          <div className="screen">
            <div className="row between">
              <div className="brand" style={{ fontSize: 13 }}>
                <span className="mark" style={{ width: 24, height: 24, borderRadius: 7 }} />
                Field-Ops
              </div>
              <Dropdown pill label={t("language")} value={language} onChange={setLanguage} options={REPORT_LANGUAGES.map((l) => ({ value: l, label: tr(`langName.${l}` as "langName.ar") }))} />
            </div>
            <h2 style={{ marginTop: 14 }}>{t("title")}</h2>
            <p className="small muted">{t("phoneSub")}</p>

            <div className="photo mt" style={{ display: "grid", placeItems: "center" }}>
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="" />
              ) : (
                <button className="btn ghost" type="button" onClick={() => photoIn.current?.click()}>
                  <Icon name="camera" /> {t("photo")}
                </button>
              )}
            </div>
            <input ref={photoIn} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={(e) => e.target.files?.[0] && setPhoto(e.target.files[0])} />
            {preview && (
              <div className="row mt" style={{ gap: 6 }}>
                <button className="btn ghost sm" onClick={() => photoIn.current?.click()}>
                  {t("photoChange")}
                </button>
                <button className="btn ghost sm" onClick={() => setPhoto(null)}>
                  {t("photoRemove")}
                </button>
              </div>
            )}

            <div className="rec">
              {rec.state === "recording" ? (
                <button className="round" style={{ background: "var(--crit)", border: 0, color: "#fff", width: 30, height: 30 }} onClick={rec.stop} aria-label={t("stop")}>
                  <Icon name="stop" />
                </button>
              ) : (
                <button className="round" style={{ background: "var(--crit)", border: 0, color: "#fff", width: 30, height: 30 }} onClick={rec.start} aria-label={rec.state === "ready" ? t("recordAgain") : t("record")}>
                  <Icon name="mic" />
                </button>
              )}
              <Wave n={30} live={rec.state === "recording"} />
              <span className="code">{rec.state === "idle" ? "0:00" : fmtSecs(rec.secs)}</span>
            </div>
            <div className="small muted" aria-live="polite">
              {rec.state === "recording" ? t("recording") : rec.state === "ready" ? t("voiceReady") : rec.state === "blocked" ? tr("public.micBlocked") : rec.state === "insecure" ? tr("public.micInsecure") : rec.state === "nomic" ? tr("public.micMissing") : null}
              {(rec.state === "blocked" || rec.state === "insecure" || rec.state === "nomic") && (
                <>
                  {" "}
                  <button className="btn ghost sm" onClick={() => audioIn.current?.click()}>
                    {t("uploadAudio")}
                  </button>
                </>
              )}
            </div>
            <input ref={audioIn} type="file" accept="audio/*" hidden onChange={(e) => e.target.files?.[0] && rec.useFile(e.target.files[0])} />

            <div className="small muted mt">{t("typeNote")}</div>
            <label className="field" style={{ background: "#fff", fontSize: 13, marginTop: 4 }}>
              <span className="visually-hidden">{t("typeNote")}</span>
              <textarea className="bare-area" rows={3} dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("notePh")} maxLength={4000} />
            </label>
            <div className="grid g2 mt" style={{ gap: 8 }}>
              <div className="field">
                <span>{t("site")}</span>
                <Dropdown label={t("site")} value={site} onChange={setSite} options={(sites ?? []).map((s) => ({ value: s.code, label: locale === "ar" ? s.nameAr : s.nameEn }))} />
              </div>
              <label className="field">
                <span>{tr("common.yourName")}</span>
                <input value={name} onChange={(e) => setName(e.target.value)} />
              </label>
            </div>
            <label className="field mt">
              <span>{t("area")}</span>
              <input value={area} onChange={(e) => setArea(e.target.value)} list="areas" />
              <datalist id="areas">
                {siteObj?.areas.map((a) => (
                  <option key={a} value={a} />
                ))}
              </datalist>
            </label>
            {err && (
              <p className="err mt" role="alert">
                {err}
              </p>
            )}
            <button className="btn mt" style={{ width: "100%", justifyContent: "center", padding: 13 }} onClick={send} disabled={busy}>
              {busy ? t("sending") : t("send")}
            </button>
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 300 }}>
          <div className="card">
            <div className="card-h">
              <h2>{t("pipeline")}</h2>
              <span className="tag ai">{result ? t("doneIn", { s: seconds(total) }) : busy ? t("running") : t("ready")}</span>
            </div>
            <div className="flow" aria-live="polite">
              {STEP_KEYS.map((k, i) => {
                const done = running > i || (result && stepMs(k) !== undefined);
                const skipped = result && stepMs(k) === undefined;
                const now = !result && running === i;
                return (
                  <div key={k} className={`st${now ? " run" : ""}`} style={{ opacity: done || now ? 1 : 0.45 }}>
                    <span className="ic" style={done && !skipped ? { background: "var(--ok)", color: "#fff", border: 0 } : undefined}>
                      {done && !skipped ? "✓" : i + 1}
                    </span>
                    <span>{t(STEP_LABEL[k])}</span>
                    <span className="t">{result ? (skipped ? "—" : `${seconds(stepMs(k)!)} s`) : now ? "…" : ""}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {result && (
            <div className="card mt" data-testid="report-result">
              <div className="row between wrap">
                <div className="row wrap">
                  <PriorityTag p={result.priority} />
                  <TradeTag trade={result.category} />
                  <span className="code muted">{result.code}</span>
                  {result.needsReview && <span className="tag warn">{t("needsReview")}</span>}
                </div>
                <SourceBadge source={result.triageSource} />
              </div>
              <h2 style={{ marginTop: 10 }}>{locale === "ar" ? result.titleAr : result.titleEn}</h2>
              <div className="grid g3 mt" style={{ gap: 8 }}>
                <div className="field">
                  <span>{t("confidence")}</span>
                  <b>{Math.round(result.confidence * 100)}%</b>
                </div>
                <div className="field">
                  <span>{t("triageTime")}</span>
                  <b>{seconds(result.triageMs)} s</b>
                </div>
                <div className="field">
                  <span>{t("technician")}</span>
                  <b>{result.technician?.name ?? t("noTechnician")}</b>
                </div>
              </div>
              {result.parts.length > 0 && (
                <div className="row mt wrap" style={{ gap: 6 }}>
                  {result.parts.map((p, i) => (
                    <span key={i} className={`tag ${p.reserved >= p.qty ? "ok" : p.reserved > 0 ? "warn" : "crit"}`}>
                      {(locale === "ar" ? p.nameAr : p.nameEn) ?? p.search}
                      {p.qty > 1 ? ` ×${p.qty}` : ""} · {p.reserved > 0 ? `${t("reserved")}${p.location ? ` · ${p.location}` : ""}` : t("toOrder")}
                    </span>
                  ))}
                </div>
              )}
              <button className="btn ghost sm mt" onClick={() => open(result.code)}>
                {t("open")}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
