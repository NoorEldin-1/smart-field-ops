import { BadRequestException } from "@nestjs/common";
import { randomBytes } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";
import type { UploadedBlob } from "../triage/ai-client";

export const UPLOAD_DIR = process.env.UPLOAD_DIR ?? join(process.cwd(), "uploads");
export const MAX_UPLOAD = 10 * 1024 * 1024;

const EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic",
  "audio/webm": "webm", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/wav": "wav", "audio/x-wav": "wav", "audio/x-m4a": "m4a",
};

export function checkUpload(file: UploadedBlob | undefined, kind: "image" | "audio"): void {
  if (!file) return;
  const base = file.mimetype.split(";")[0];
  if (!base.startsWith(`${kind}/`) || !EXT[base]) throw new BadRequestException(`Unsupported ${kind} type ${file.mimetype}`);
  if (file.buffer.length > MAX_UPLOAD) throw new BadRequestException("File larger than 10 MB");
}

/** Stores a file under a random name; returns its public URL path. */
export async function store(file: UploadedBlob): Promise<string> {
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${randomBytes(16).toString("hex")}.${EXT[file.mimetype.split(";")[0]] ?? "bin"}`;
  await writeFile(join(UPLOAD_DIR, name), file.buffer);
  return `/uploads/${name}`;
}
