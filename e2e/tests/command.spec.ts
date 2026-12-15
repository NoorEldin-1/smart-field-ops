import { expect, test } from "@playwright/test";
import { reportByApi, resetDemo } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

test("command center shows a pin for a new critical ticket and opens it", async ({ page, request }) => {
  await page.goto("/en");
  await expect(page.getByRole("heading", { name: "Command center" })).toBeVisible();
  const t = await reportByApi(request, "KDC", "Server room AC is leaking water and not cooling, room is getting hot");
  const pin = page.locator(".pin", { hasText: /AC|cool|leak/i }).first();
  await expect(pin).toBeVisible({ timeout: 20_000 });
  await pin.click();
  await expect(page).toHaveURL(new RegExp(`ticket=${t.code}`));
  await expect(page.getByRole("dialog", { name: "Ticket" })).toBeVisible();
});

test("ticket list updates live without a reload", async ({ page, request }) => {
  await page.goto("/en/tickets");
  const before = await page.locator(".tk").count();
  await reportByApi(request, "DRC", "Water heater not working, no hot water in block C");
  await expect(page.locator(".tk")).toHaveCount(before + 1, { timeout: 20_000 });
});

test("filters live in the URL", async ({ page, request }) => {
  await reportByApi(request, "DAT", "Breaker tripped and burning smell in DB-04");
  await page.goto("/en/tickets?priority=LOW");
  await expect(page.getByRole("radio", { name: "Low" })).toHaveAttribute("aria-checked", "true");
});

test("Ctrl+K opens search", async ({ page }) => {
  await page.goto("/en");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog", { name: "Search" })).toBeVisible();
});
