import { expect, test } from "@playwright/test";
import { API, freeStock, reportByApi, resetDemo } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

test("start then resolve: stock goes down and the ticket cannot go back", async ({ page, request }) => {
  const before = await freeStock(request, "EL-BRK-32A");
  const t = await reportByApi(request, "DAT", "The 32A breaker in DB-04 is burnt, smoke and burning smell");
  const reserved = t.parts.find((p) => p.sku === "EL-BRK-32A")?.reserved ?? 0;
  expect(reserved).toBeGreaterThan(0);
  expect(await freeStock(request, "EL-BRK-32A")).toBe(before - reserved);

  await page.goto(`/en/tickets?ticket=${t.code}`);
  const drawer = page.getByRole("dialog", { name: "Ticket" });
  await drawer.getByRole("button", { name: "Start work" }).click();
  await expect(drawer.locator(".step.done")).toHaveCount(3);
  await drawer.getByRole("button", { name: "Resolve" }).click();
  await expect(drawer.locator(".step.done")).toHaveCount(4);

  const parts = (await (await request.get(`${API}/store/parts?q=EL-BRK-32A`)).json()) as { onShelf: number; reserved: number }[];
  expect(parts[0].reserved).toBe(0);
  const back = await request.post(`${API}/tickets/${t.code}/transition`, { data: { to: "OPEN", by: "e2e" } });
  expect(back.status()).toBe(400);
});

test("correcting a ticket is logged in the timeline", async ({ page, request }) => {
  const t = await reportByApi(request, "RHQ", "lights");
  await page.goto(`/en/tickets?ticket=${t.code}`);
  const drawer = page.getByRole("dialog", { name: "Ticket" });
  await drawer.getByRole("button", { name: /Correct/ }).click();
  const dlg = page.getByRole("dialog", { name: /Correct/ });
  await dlg.getByRole("button", { name: "Priority" }).click();
  await page.getByRole("option", { name: "High" }).click();
  await dlg.getByLabel("Your name").fill("E2E Supervisor");
  await dlg.getByRole("button", { name: /Save/ }).click();
  await expect(drawer).toContainText("E2E Supervisor");
});
