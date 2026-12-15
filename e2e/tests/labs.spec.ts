import { expect, test } from "@playwright/test";
import { API, noConsoleErrors, resetDemo } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

test("sensor lab draws the chiller in 3D with live pins and the path of a reading", async ({ page }) => {
  const clean = await noConsoleErrors(page);
  await page.goto("/en/labs");
  await page.getByTestId("open-3d").click();
  await expect(page.getByTestId("lab-stage").locator("canvas")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("pin-vibration")).toBeVisible();
  // On a phone the labels can overlap; fire the click on the pin itself.
  await page.getByTestId("pin-chw_supply").dispatchEvent("click");
  await expect(page.getByTestId("sensor-card")).toContainText("Chilled-water supply");
  const path = page.getByTestId("reading-path");
  await expect(path).toContainText("Drawn, not connected");
  await expect(path).toContainText("Checked and stored");
  clean();
});

test("demo lab starts a story, shows it running and heals everything", async ({ page, request }) => {
  await page.goto("/en/labs?lab=demo");
  await page.getByTestId("story-belt").click();
  await page.getByTestId("start-fault").click();
  await expect(page.getByTestId("running-DAT-AHU-01")).toBeVisible();
  await page.getByTestId("heal-all").click();
  await expect(page.getByText("No fault running")).toBeVisible();
  const running = await (await request.get(`${API}/demo/faults`)).json();
  expect(running).toEqual([]);
});
