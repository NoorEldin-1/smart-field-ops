"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/** Draws an SVG string onto a canvas and returns it as a PNG File (for demo photos). */
export async function svgToPngFile(svg: string, name: string, w = 900, h = 570): Promise<File> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise<void>((ok, fail) => {
      img.onload = () => ok();
      img.onerror = () => fail(new Error("demo photo failed"));
      img.src = url;
    });
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d")!.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("canvas"))), "image/png"));
    return new File([blob], name, { type: "image/png" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type RecState = "idle" | "recording" | "ready" | "blocked" | "insecure" | "nomic";

/** Microphone voice note through MediaRecorder. */
export function useRecorder() {
  const [state, setState] = useState<RecState>("idle");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [secs, setSecs] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);

  const stop = useCallback(() => {
    rec.current?.stop();
    clearInterval(timer.current);
  }, []);

  const start = useCallback(async () => {
    // Browsers only open the microphone on https (or localhost).
    if (typeof window !== "undefined" && (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")) {
      setState("insecure");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm", "audio/ogg", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setBlob(new Blob(chunks, { type: (r.mimeType || "audio/webm").split(";")[0] }));
        setState("ready");
      };
      rec.current = r;
      r.start();
      setSecs(0);
      setState("recording");
      timer.current = setInterval(() => setSecs((s) => (s >= 119 ? (stop(), s) : s + 1)), 1000);
    } catch (e) {
      // NotAllowed = the person or the browser said no; anything else = no working microphone (missing, busy, or off in the OS).
      setState((e as DOMException)?.name === "NotAllowedError" || (e as DOMException)?.name === "SecurityError" ? "blocked" : "nomic");
    }
  }, [stop]);

  const reset = useCallback(() => {
    setBlob(null);
    setSecs(0);
    setState("idle");
  }, []);

  const useFile = useCallback((f: File) => {
    setBlob(f);
    setState("ready");
  }, []);

  useEffect(() => () => clearInterval(timer.current), []);

  const file = blob ? new File([blob], `voice.${blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "m4a" : blob.type.includes("mpeg") ? "mp3" : blob.type.includes("wav") ? "wav" : "webm"}`, { type: blob.type }) : null;
  return { state, file, secs, start, stop, reset, useFile };
}

export const fmtSecs = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function Wave({ n = 42, live = false }: { n?: number; live?: boolean }) {
  return (
    <div className={`wave${live ? " live" : ""}`} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{ height: 4 + Math.abs(Math.sin(i * 0.7) * 16) + (i % 3) * 2 }} />
      ))}
    </div>
  );
}

const MB = 1024 * 1024;
export const MAX_ATTACHMENTS = 5;
export type MediaKind = "image" | "video" | "audio" | "document";
export const LIMIT_MB: Record<MediaKind, number> = { image: 20, video: 60, audio: 20, document: 20 };

export function mediaKind(f: File): MediaKind | null {
  const t = (f.type || "").toLowerCase();
  const n = f.name.toLowerCase();
  if (t.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif|gif)$/.test(n)) return "image";
  if (t.startsWith("video/") || /\.(mp4|mov|webm|3gp)$/.test(n)) return "video";
  if (t.startsWith("audio/") || /\.(m4a|mp3|aac|ogg|wav|amr|opus)$/.test(n)) return "audio";
  if (t === "application/pdf" || n.endsWith(".pdf")) return "document";
  return null;
}

/** Problem with this file, or null when it can be sent. */
export function fileProblem(f: File): "type" | "size" | null {
  const k = mediaKind(f);
  if (!k) return "type";
  return f.size > LIMIT_MB[k] * MB ? "size" : null;
}

/** Large phone photos are resized to 2000 px JPEG before upload; anything else is sent as is. */
export async function shrinkImage(f: File, max = 2000, quality = 0.85): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < 1.5 * MB || typeof createImageBitmap === "undefined") return f;
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", quality));
    if (!blob || blob.size >= f.size) return f;
    return new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return f;
  }
}

/** Some phones give files with no type (e.g. HEIC, AMR); fill it from the name so the server accepts it. */
export function withType(f: File): File {
  if (f.type) return f;
  const ext = f.name.toLowerCase().split(".").pop() ?? "";
  const map: Record<string, string> = {
    heic: "image/heic", heif: "image/heif", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
    mov: "video/quicktime", mp4: "video/mp4", "3gp": "video/3gpp", m4a: "audio/mp4", aac: "audio/aac", amr: "audio/amr",
    mp3: "audio/mpeg", ogg: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", pdf: "application/pdf",
  };
  return map[ext] ? new File([f], f.name, { type: map[ext] }) : f;
}
