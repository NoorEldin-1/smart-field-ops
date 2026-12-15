"use client";
import { REPORT_LANGUAGES } from "@sfo/shared";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { ApiError, fetcher, post } from "@/lib/api";
import { fmtSecs, useRecorder, Wave } from "@/lib/media";
import { miniSite, SITE_KIND } from "../iso/engine";
import { BrandMark, Icon } from "../ui/Icon";
import { useDuration } from "../ui/Misc";

interface PublicSite {
  code: string;
  nameEn: string;
  nameAr: string;
  cityEn: string;
  cityAr: string;
  areas: string[];
}
interface Sent {
  code: string;
  trackingToken: string;
  priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  category: "ELECTRICAL" | "HVAC" | "PLUMBING" | "GENERAL";
  titleEn: string;
  titleAr: string;
}
const SLA_MIN = { CRITICAL: 30, HIGH: 120, MEDIUM: 480, LOW: 2880 } as const;
const LANG_LABEL: Record<string, string> = { ar: "العربية", en: "English", ur: "اردو", hi: "हिन्दी", tl: "Tagalog", bn: "বাংলা" };

export function PublicShell({ children }: { children: React.ReactNode }) {
  const locale = useLocale();
  const tr = useTranslations();
  const other = locale === "ar" ? "en" : "ar";
  return (
    <div className="pub">
      <header className="pub-top">
        <div className="brand">
          <BrandMark />
          <span>Field-Ops</span>
        </div>
        <a className="pill" href={typeof window === "undefined" ? `/${other}` : location.pathname.replace(/^\/(en|ar)/, `/${other}`)} lang={other}>
          {tr("nav.languageShort")}
        </a>
      </header>
      {children}
      <div className="foot" style={{ justifyContent: "center", gap: 20 }}>
        <span>{tr("common.client")}</span>
        <span>{tr("common.powered")}</span>
      </div>
    </div>
  );
}

export function PublicReport({ siteCode }: { siteCode: string }) {
  const t = useTranslations("public");
  const tr = useTranslations();
  const locale = useLocale();
  const dur = useDuration();
  const { data: site, error: siteErr } = useSWR<PublicSite>(`/public/sites/${siteCode}`, fetcher);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [danger, setDanger] = useState(false);
  const [area, setArea] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [updates, setUpdates] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState<Sent | null>(null);
  const [copied, setCopied] = useState(false);
  const rec = useRecorder();
  const camIn = useRef<HTMLInputElement>(null);
  const fileIn = useRef<HTMLInputElement>(null);
  const scene = useMemo(() => miniSite(SITE_KIND[siteCode] ?? "hq"), [siteCode]);

  useEffect(() => {
    if (!photo) return setPreview(null);
    const u = URL.createObjectURL(photo);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);

  const progress = (photo ? 40 : 0) + (text.trim() || rec.file ? 40 : 0) + (area ? 10 : 0) + (name || phone ? 10 : 0);

  const send = async () => {
    if (!photo && !text.trim() && !rec.file) return setErr(t("needSomething"));
    setErr("");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("site", siteCode);
      fd.set("text", text);
      fd.set("language", "auto");
      fd.set("danger", String(danger));
      if (area) fd.set("area", area);
      if (name) fd.set("name", name);
      if (phone && updates) fd.set("phone", phone);
      if (photo) fd.set("photo", photo);
      if (rec.file) fd.set("audio", rec.file);
      setSent(await post<Sent>("/public/reports", fd));
      scrollTo({ top: 0 });
    } catch (e) {
      setErr(e instanceof ApiError && e.status === 429 ? t("tooMany") : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const again = () => {
    setSent(null);
    setPhoto(null);
    setText("");
    setDanger(false);
    rec.reset();
  };

  const trackUrl = sent ? `${location.origin}/${locale}/t/${sent.trackingToken}` : "";

  if (siteErr)
    return (
      <PublicShell>
        <main className="pub-main" style={{ maxWidth: 640, margin: "40px auto" }}>
          <section className="pub-card" style={{ textAlign: "center", padding: 34 }}>
            <h1 style={{ fontSize: 24, justifyContent: "center" }}>{t("unknownSite")}</h1>
          </section>
        </main>
      </PublicShell>
    );

  return (
    <PublicShell>
      <div className="pub-grid">
        <aside className="pub-side">
          <div className="pub-site">
            <div className="pub-scene" dangerouslySetInnerHTML={{ __html: scene }} />
            <div className="pub-site-b">
              <span className="tag ok live">
                <span className="dot" />
                {t("onDuty")}
              </span>
              <h2 style={{ marginTop: 10, fontSize: 22, fontWeight: 500 }}>{site ? (locale === "ar" ? site.nameAr : site.nameEn) : "…"}</h2>
              <div className="muted small">
                {site ? (locale === "ar" ? site.cityAr : site.cityEn) : ""} · {t("fromQr")}
              </div>
            </div>
          </div>
          <div className="card">
            <h3>{t("after")}</h3>
            <ol className="pub-steps">
              <li>
                <b>{t("a1")}</b>
                <span>{t("a1s")}</span>
              </li>
              <li>
                <b>{t("a2")}</b>
                <span>{t("a2s")}</span>
              </li>
              <li>
                <b>{t("a3")}</b>
                <span>{t("a3s")}</span>
              </li>
            </ol>
          </div>
          <div className="card pub-langs">
            <h3>{t("langs")}</h3>
            <div className="chips mt">
              {REPORT_LANGUAGES.filter((l) => l !== "auto").map((l) => (
                <span key={l} className="chip" lang={l}>
                  {LANG_LABEL[l]}
                </span>
              ))}
            </div>
            <p className="small muted mt">{t("privacy")}</p>
          </div>
          <div className="pub-emerg">
            <b>{t("emergTitle")}</b>
            <span>{t("emergBody")}</span>
          </div>
        </aside>

        <main className="pub-main">
          {sent ? (
            <div>
              <section className="pub-card" style={{ textAlign: "center", padding: 34 }} data-testid="public-done">
                <div className="done-ic">✓</div>
                <h1 style={{ fontSize: 28, justifyContent: "center", marginTop: 14 }}>{t("received")}</h1>
                <p className="sub" style={{ margin: "6px auto 0" }}>
                  {t("receivedSub")}
                </p>
                <div className="code" style={{ fontSize: 24, marginTop: 16 }}>
                  {sent.code}
                </div>
                <div className="row mt" style={{ justifyContent: "center" }}>
                  <button
                    className="btn sm"
                    onClick={async () => {
                      await navigator.clipboard?.writeText(trackUrl);
                      setCopied(true);
                    }}
                  >
                    <Icon name="link" /> {copied ? t("copied") : t("copy")}
                  </button>
                  <a className="btn ghost sm" href={trackUrl}>
                    {t("track")}
                  </a>
                  <button className="btn ghost sm" onClick={again}>
                    {t("again")}
                  </button>
                </div>
              </section>
              <section className="pub-card">
                <div className="row between wrap">
                  <h3>{t("yourReport")}</h3>
                  <span className={`tag ${sent.priority === "CRITICAL" || sent.priority === "HIGH" ? "crit" : sent.priority === "MEDIUM" ? "warn" : ""}`}>
                    {t("within", { priority: tr(`priority.${sent.priority}`), time: dur(SLA_MIN[sent.priority]) })}
                  </span>
                </div>
                <p className="small mt" style={{ color: "var(--ink-2)" }}>
                  {t("understood", { title: locale === "ar" ? sent.titleAr : sent.titleEn })} {t("sentTo", { trade: tr(`trade.${sent.category}`) })}
                </p>
              </section>
            </div>
          ) : (
            <div>
              <div className="pub-head">
                <h1>{t("title")}</h1>
                <p className="sub">{t("sub")}</p>
                <div className="pub-progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={t("progress")}>
                  <i style={{ width: `${progress}%` }} />
                </div>
                <div className="small muted">{t("progress")}</div>
              </div>

              <section className="pub-card">
                <div className="pub-q">
                  <span className="pub-n">1</span>
                  <div>
                    <h3>{t("q1")}</h3>
                    <p className="small muted">{t("q1s")}</p>
                  </div>
                </div>
                <div className="drop">
                  {preview && (
                    <div className="drop-preview">
                      <div className="photo" style={{ height: "100%" }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={preview} alt="" />
                      </div>
                      <button className="drop-x" aria-label={t("removePhoto")} onClick={() => setPhoto(null)}>
                        ✕
                      </button>
                      <span className="drop-ok">✓ {t("photoAdded")}</span>
                    </div>
                  )}
                  <div className="drop-actions">
                    <button className="tile" type="button" onClick={() => camIn.current?.click()}>
                      <Icon name="camera" size={22} />
                      <b>{t("take")}</b>
                      <span>{t("takeS")}</span>
                    </button>
                    <button className="tile" type="button" onClick={() => fileIn.current?.click()}>
                      <Icon name="image" size={22} />
                      <b>{t("choose")}</b>
                      <span>{t("chooseS")}</span>
                    </button>
                  </div>
                  <input ref={camIn} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && setPhoto(e.target.files[0])} />
                  <input ref={fileIn} type="file" accept="image/jpeg,image/png,image/webp" hidden data-testid="public-photo" onChange={(e) => e.target.files?.[0] && setPhoto(e.target.files[0])} />
                </div>
              </section>

              <section className="pub-card">
                <div className="pub-q">
                  <span className="pub-n">2</span>
                  <div>
                    <h3>{t("q2")}</h3>
                    <p className="small muted">{t("q2s")}</p>
                  </div>
                </div>
                <div className="voice">
                  <button className="voice-btn" aria-label={rec.state === "recording" ? t("stop") : t("record")} onClick={rec.state === "recording" ? rec.stop : rec.start}>
                    <Icon name={rec.state === "recording" ? "stop" : "mic"} size={20} />
                  </button>
                  <div className="voice-mid">
                    <Wave live={rec.state === "recording"} />
                    <div className="small muted" aria-live="polite">
                      {rec.state === "idle" ? t("record") : rec.state === "blocked" ? tr("report.micBlocked") : t("voiceNote", { s: fmtSecs(rec.secs) })}
                    </div>
                  </div>
                  {rec.state === "ready" && (
                    <button className="btn ghost sm" onClick={rec.reset}>
                      {t("recordAgain")}
                    </button>
                  )}
                </div>
                <div className="or">
                  <span>{t("orType")}</span>
                </div>
                <label className="field">
                  <span>{t("description")}</span>
                  <textarea rows={3} dir="auto" placeholder={t("descPh")} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} />
                </label>
                <div className="mt">
                  <div className="small" style={{ fontWeight: 500 }} id="danger-q">
                    {t("danger")}
                  </div>
                  <div className="choice mt" role="radiogroup" aria-labelledby="danger-q">
                    <button role="radio" aria-checked={danger} onClick={() => setDanger(true)}>
                      <b>{t("yes")}</b>
                      <span>{t("yesS")}</span>
                    </button>
                    <button role="radio" aria-checked={!danger} onClick={() => setDanger(false)}>
                      <b>{t("no")}</b>
                      <span>{t("noS")}</span>
                    </button>
                  </div>
                </div>
              </section>

              <section className="pub-card">
                <div className="pub-q">
                  <span className="pub-n">3</span>
                  <div>
                    <h3>{t("q3")}</h3>
                    <p className="small muted">{t("q3s")}</p>
                  </div>
                </div>
                <div className="grid g2" style={{ gap: 12 }}>
                  <div className="field">
                    <span>{t("site")}</span>
                    <b>{site ? (locale === "ar" ? site.nameAr : site.nameEn) : "…"}</b>
                  </div>
                  <label className="field">
                    <span>{t("area")}</span>
                    <input value={area} onChange={(e) => setArea(e.target.value)} placeholder={t("areaPh")} list="pub-areas" />
                    <datalist id="pub-areas">
                      {site?.areas.map((a) => (
                        <option key={a} value={a} />
                      ))}
                    </datalist>
                  </label>
                </div>
              </section>

              <section className="pub-card">
                <div className="pub-q">
                  <span className="pub-n">4</span>
                  <div>
                    <h3>{t("q4")}</h3>
                    <p className="small muted">{t("q4s")}</p>
                  </div>
                </div>
                <div className="grid g2" style={{ gap: 12 }}>
                  <label className="field">
                    <span>{t("name")}</span>
                    <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
                  </label>
                  <label className="field">
                    <span>{t("mobile")}</span>
                    <input inputMode="tel" placeholder={t("mobilePh")} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" dir="ltr" />
                  </label>
                </div>
                <label className="check-row mt">
                  <input type="checkbox" checked={updates} onChange={(e) => setUpdates(e.target.checked)} />
                  <span>{t("updates")}</span>
                </label>
              </section>

              {err && (
                <p className="err" role="alert">
                  {err}
                </p>
              )}
              <div className="pub-send">
                <span className="small muted">{t("consent")}</span>
                <button className="btn" onClick={send} disabled={busy} style={{ padding: "13px 26px", fontSize: 14 }}>
                  {busy ? t("sending") : t("send")}
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </PublicShell>
  );
}
