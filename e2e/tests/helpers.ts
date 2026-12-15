import { expect, type APIRequestContext, type Page } from "@playwright/test";
import path from "node:path";

export const API = process.env.API_URL ?? "http://localhost:4000";
export const photo = (name: string) => path.join(__dirname, "..", "fixtures", name);

/** Puts the seed data back so each spec starts the same. */
export async function resetDemo(request: APIRequestContext) {
  const r = await request.post(`${API}/demo/reset`);
  expect(r.ok()).toBeTruthy();
}

export async function freeStock(request: APIRequestContext, sku: string): Promise<number> {
  const r = await request.get(`${API}/store/parts?q=${sku}`);
  const parts = (await r.json()) as { sku: string; free: number }[];
  return parts.find((p) => p.sku === sku)!.free;
}

export async function reportByApi(request: APIRequestContext, site: string, text: string, extra: Record<string, string> = {}) {
  const r = await request.post(`${API}/reports`, { multipart: { site, text, language: "auto", ...extra } });
  expect(r.ok()).toBeTruthy();
  return (await r.json()) as { code: string; status: string; parts: { sku: string | null; reserved: number; qty: number }[] };
}

export async function noConsoleErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return () => expect(errors.filter((e) => !/favicon|EventSource|ERR_CONNECTION/.test(e))).toEqual([]);
}
