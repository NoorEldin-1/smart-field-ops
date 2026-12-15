import { expect, test } from "@playwright/test";
import { photo, resetDemo } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

test("public QR form sends a report and the tracking link works", async ({ page }) => {
  await page.goto("/en/r/DAT");
  await expect(page.getByRole("heading", { name: "Report a problem" })).toBeVisible();
  await page.getByTestId("public-photo").setInputFiles(photo("leak.png"));
  await page.getByRole("textbox", { name: "Description" }).fill("Water is dripping from the ceiling near the lift, the floor is wet");
  await page.getByRole("button", { name: "Send report" }).click();
  const done = page.getByTestId("public-done");
  await expect(done).toBeVisible();
  await expect(done).toContainText(/TKT-\d{4}-\d{3}/);
  await page.getByRole("link", { name: "Follow your report" }).click();
  await expect(page.getByTestId("track")).toBeVisible();
  await expect(page.getByTestId("track")).not.toContainText(/05\d{8}/);
});

test("unknown site shows a clear message", async ({ page }) => {
  await page.goto("/en/r/NOPE");
  await expect(page.getByText("This QR code is not linked to a site.")).toBeVisible();
});

test("saying someone is in danger makes it critical", async ({ page }) => {
  await page.goto("/en/r/RHQ");
  await page.getByRole("textbox", { name: "Description" }).fill("Something smells strange in the corridor");
  await page.getByRole("radio", { name: /Yes/ }).click();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByTestId("public-done")).toBeVisible();
  await expect(page.locator(".pub-card .tag")).toContainText("Critical");
});
