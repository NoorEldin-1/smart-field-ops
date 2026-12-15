"use client";
import { REPORT_LANGUAGES } from "@sfo/shared";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { Link, usePathname } from "@/i18n/routing";
import { ApiError, fetcher, post } from "@/lib/api";
import { fileProblem, fmtSecs, LIMIT_MB, MAX_ATTACHMENTS, mediaKind, shrinkImage, useRecorder, Wave, withType } from "@/lib/media";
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
  const path = usePathname();
  return (
    <div className="pub">
      <header className="pub-top">
        <div className="brand">
          <BrandMark />
          <span>Field-Ops</span>
        </div>
        <Link className="pill" href={path} locale={other} lang={other}>
          {tr("nav.languageShort")}
        </Link>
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
  const [media, setMedia] = useState<{ file: File; url: string }[]>([]);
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
  const vidIn = useRef<HTMLInputElement>(null);
  const fileIn = useRef<HTMLInputElement>(null);
  const audioIn = useRef<HTMLInputElement>(null);
  const [fileErr, setFileErr] = useState("");
  const photo = media.find((m) => mediaKind(m.file) === "image")?.file ?? null;
  const scene = useMemo(() => miniSite(SITE_KIND[siteCode] ?? "hq"), [siteCode]);

  const mediaRef = useRef(media);
  mediaRef.current = media;
  useEffect(() => () => mediaRef.current.forEach((m) => URL.revokeObjectURL(m.url)), []);

  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    setFileErr("");
    const room = MAX_ATTACHMENTS - media.length;
    const picked = [...list].map(withType);
    if (picked.length > room) setFileErr(t("tooManyFiles", { n: MAX_ATTACHMENTS }));
    const ok: { file: File; url: string }[] = [];
    for (const raw of picked.slice(0, Math.max(0, room))) {
      const problem = fileProblem(raw);
      const k = mediaKind(raw);
      if (problem === "type" || k === "audio") {
        if (k === "audio") {
          rec.useFile(raw);
          continue;
        }
        setFileErr(t("badType", { name: raw.name }));
        continue;
      }
      const f = k === "image" ? await shrinkImage(raw) : raw;
      if (fileProblem(f) === "size") {
        setFileErr(t("tooBig", { name: raw.name, mb: LIMIT_MB[k!] }));
        continue;
      }
      ok.push({ file: f, url: URL.createObjectURL(f) });
    }
    setMedia((m) => [...m, ...ok]);
  };

  const removeAt = (i: number) =>
    setMedia((m) => {
      URL.revokeObjectURL(m[i].url);
      return m.filter((_, j) => j !== i);
    });

  const pickAudio = (f: File | undefined) => {
    if (!f) return;
    const file = withType(f);
    if (mediaKind(file) !== "audio") return setFileErr(t("badType", { name: f.name }));
    if (fileProblem(file) === "size") return setFileErr(t("tooBig", { name: f.name, mb: LIMIT_MB.audio }));
    setFileErr("");
    rec.useFile(file);
  };

  const progress = (media.length ? 40 : 0) + (text.trim() || rec.file ? 40 : 0) + (area ? 10 : 0) + (name || phone ? 10 : 0);

  const send = async () => {
    if (!media.length && !text.trim() && !rec.file) return setErr(t("needSomething"));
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
      for (const m of media) if (m.file !== photo) fd.append("files", m.file);
      if (rec.file) fd.set("audio", rec.file);
      setSent(await post<Sent>("/public/reports", fd));
      scrollTo({ top: 0 });
    } catch (e) {
      setErr(
        e instanceof ApiError && e.status === 429 ? t("tooMany") : e instanceof ApiError && e.status === 413 ? t("tooBigAll") : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  };

  const again = () => {
    setSent(null);
    media.forEach((m) => URL.revokeObjectURL(m.url));
    setMedia([]);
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
                <div className={media.length ? "drop" : "drop drop-empty"}>
                  {media.length > 0 && (
                    <div className="media-grid">
                      {media.map((m, i) => {
                        const k = mediaKind(m.file);
                        return (
                          <div className="media-item" key={m.url}>
                            {k === "image" ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={m.url} alt="" />
                            ) : k === "video" ? (
                              <video src={m.url} muted playsInline preload="metadata" controls />
                            ) : (
                              <div className="media-doc">
                                <Icon name="file" size={22} />
                                <span>{m.file.name}</span>
                              </div>
                            )}
                            <button className="drop-x" type="button" aria-label={t("removeFile", { name: m.file.name })} onClick={() => removeAt(i)}>
                              ✕
                            </button>
                          </div>
                        );
                      })}
                      <span className="drop-ok">✓ {t("filesAdded", { n: media.length })}</span>
                    </div>
                  )}
                  <div className="drop-actions">
                    <button className="tile" type="button" onClick={() => camIn.current?.click()} disabled={media.length >= MAX_ATTACHMENTS}>
                      <Icon name="camera" size={22} />
                      <b>{t("take")}</b>
                      <span>{t("takeS")}</span>
                    </button>
                    <button className="tile" type="button" onClick={() => vidIn.current?.click()} disabled={media.length >= MAX_ATTACHMENTS}>
                      <Icon name="video" size={22} />
                      <b>{t("takeVideo")}</b>
                      <span>{t("takeVideoS")}</span>
                    </button>
                    <button className="tile" type="button" onClick={() => fileIn.current?.click()} disabled={media.length >= MAX_ATTACHMENTS}>
                      <Icon name="image" size={22} />
                      <b>{t("choose")}</b>
                      <span>{t("chooseS", { n: MAX_ATTACHMENTS })}</span>
                    </button>
                  </div>
                  <input ref={camIn} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
                  <input ref={vidIn} type="file" accept="video/*" capture="environment" hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
                  <input
                    ref={fileIn}
                    type="file"
                    multiple
                    accept="image/*,video/*,application/pdf,.heic,.heif,.mov"
                    hidden
                    data-testid="public-photo"
                    onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }}
                  />
                </div>
                {fileErr && (
                  <p className="err small mt" role="alert" aria-live="polite">
                    {fileErr}
                  </p>
                )}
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
                  <button className="voice-btn" type="button" aria-label={rec.state === "recording" ? t("stop") : t("record")} onClick={rec.state === "recording" ? rec.stop : rec.start}>
                    <Icon name={rec.state === "recording" ? "stop" : "mic"} size={20} />
                  </button>
                  <div className="voice-mid">
                    <Wave live={rec.state === "recording"} />
                    <div className="small muted" aria-live="polite">
                      {rec.state === "idle"
                        ? t("record")
                        : rec.state === "blocked"
                          ? t("micBlocked")
                          : rec.state === "insecure"
                            ? t("micInsecure")
                            : rec.state === "nomic"
                              ? t("micMissing")
                            : rec.state === "ready" && rec.secs === 0
                              ? t("voiceFile", { name: rec.file?.name ?? "" })
                              : t("voiceNote", { s: fmtSecs(rec.secs) })}
                    </div>
                  </div>
                  {rec.state === "ready" ? (
                    <button className="btn ghost sm" type="button" onClick={rec.reset}>
                      {t("recordAgain")}
                    </button>
                  ) : (
                    rec.state !== "recording" && (
                      <button className="btn ghost sm" type="button" onClick={() => audioIn.current?.click()}>
                        <Icon name="upload" /> {t("uploadVoice")}
                      </button>
                    )
                  )}
                  <input
                    ref={audioIn}
                    type="file"
                    accept="audio/*,.m4a,.aac,.amr,.opus,.ogg,.mp3,.wav"
                    hidden
                    data-testid="public-audio"
                    onChange={(e) => { pickAudio(e.target.files?.[0]); e.target.value = ""; }}
                  />
                </div>
                {rec.file && rec.state === "ready" && <AudioPreview file={rec.file} />}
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

function AudioPreview({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url ? <audio className="voice-preview" src={url} controls preload="metadata" /> : null;
}
