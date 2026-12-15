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

export type RecState = "idle" | "recording" | "ready" | "blocked";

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
    } catch {
      setState("blocked");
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
