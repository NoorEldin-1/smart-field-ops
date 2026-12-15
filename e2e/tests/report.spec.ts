import { expect, test } from "@playwright/test";
import { resetDemo } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

test("demo report (Urdu breaker) becomes a critical electrical ticket with parts", async ({ page }) => {
  await page.goto("/en/report");
  await page.getByRole("button", { name: /Burnt 32A breaker/ }).click();
  await expect(page.locator(".photo img")).toBeVisible();
  await page.getByRole("button", { name: "Send report" }).click();
  const result = page.getByTestId("report-result");
  await expect(result).toBeVisible();
  await expect(result).toContainText("Critical");
  await expect(result).toContainText("Electrical");
  await expect(result).toContainText(/TKT-\d{4}-\d{3}/);
  await expect(result.locator(".tag.ok, .tag.warn").first()).toBeVisible();
  await result.getByRole("button", { name: "Open the ticket" }).click();
  await expect(page.getByRole("dialog", { name: "Ticket" })).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("Dispatch log");
});

test("an empty report asks for something", async ({ page }) => {
  await page.goto("/en/report");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByRole("alert")).toContainText("Add a photo or a few words");
});

test("Arabic screen is right-to-left", async ({ page }) => {
  await page.goto("/ar/report");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("الإبلاغ عن عطل");
});
