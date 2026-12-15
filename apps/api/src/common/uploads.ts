import { BadRequestException } from "@nestjs/common";
import { randomBytes } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";
import type { UploadedBlob } from "../triage/ai-client";

export const UPLOAD_DIR = process.env.UPLOAD_DIR ?? join(process.cwd(), "uploads");
const MB = 1024 * 1024;
/** Hard cap per file at the multipart parser; per-kind caps below. */
export const MAX_UPLOAD = 60 * MB;
export const MAX_FILES = 5;

export type UploadKind = "image" | "audio" | "video" | "document";

export const KIND_LIMIT: Record<UploadKind, number> = { image: 20 * MB, audio: 20 * MB, video: 60 * MB, document: 20 * MB };

const TYPES: Record<string, { ext: string; kind: UploadKind }> = {
  "image/jpeg": { ext: "jpg", kind: "image" },
  "image/png": { ext: "png", kind: "image" },
  "image/webp": { ext: "webp", kind: "image" },
  "image/heic": { ext: "heic", kind: "image" },
  "image/heif": { ext: "heif", kind: "image" },
  "image/gif": { ext: "gif", kind: "image" },
  "audio/webm": { ext: "webm", kind: "audio" },
  "audio/ogg": { ext: "ogg", kind: "audio" },
  "audio/mpeg": { ext: "mp3", kind: "audio" },
  "audio/mp4": { ext: "m4a", kind: "audio" },
  "audio/x-m4a": { ext: "m4a", kind: "audio" },
  "audio/aac": { ext: "aac", kind: "audio" },
  "audio/x-aac": { ext: "aac", kind: "audio" },
  "audio/wav": { ext: "wav", kind: "audio" },
  "audio/x-wav": { ext: "wav", kind: "audio" },
  "audio/3gpp": { ext: "3gp", kind: "audio" },
  "audio/amr": { ext: "amr", kind: "audio" },
  "video/mp4": { ext: "mp4", kind: "video" },
  "video/quicktime": { ext: "mov", kind: "video" },
  "video/webm": { ext: "webm", kind: "video" },
  "video/3gpp": { ext: "3gp", kind: "video" },
  "application/pdf": { ext: "pdf", kind: "document" },
};

export const baseType = (mime: string) => mime.split(";")[0].trim().toLowerCase();
export const kindOf = (mime: string): UploadKind | null => TYPES[baseType(mime)]?.kind ?? null;

/** Checks type and size. `kinds` lists what this field accepts. */
export function checkUpload(file: UploadedBlob | undefined, ...kinds: UploadKind[]): void {
  if (!file) return;
  const kind = kindOf(file.mimetype);
  if (!kind || !kinds.includes(kind)) throw new BadRequestException(`Unsupported file type ${file.mimetype || "unknown"}`);
  if (file.buffer.length > KIND_LIMIT[kind])
    throw new BadRequestException(`${file.originalname || "File"} is larger than ${KIND_LIMIT[kind] / MB} MB`);
}

/** Stores a file under a random name; returns its public URL path. */
export async function store(file: UploadedBlob): Promise<string> {
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${randomBytes(16).toString("hex")}.${TYPES[baseType(file.mimetype)]?.ext ?? "bin"}`;
  await writeFile(join(UPLOAD_DIR, name), file.buffer);
  return `/uploads/${name}`;
}
