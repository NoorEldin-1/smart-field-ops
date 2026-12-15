import { expect, test } from "@playwright/test";
import { API, noConsoleErrors, resetDemo } from "./helpers";

// Real detector on the running stack: a fault ramps over 1 minute, so allow a few minutes per test.
test.describe.configure({ timeout: 6 * 60_000 });
test.beforeEach(async ({ request }) => resetDemo(request));

async function activeAlertFor(request: import("@playwright/test").APIRequestContext, tag: string) {
  const r = await request.get(`${API}/alerts?state=active`);
  return ((await r.json()) as { code: string; severity: string; state: string; asset: { tag: string } }[]).find((a) => a.asset.tag === tag);
}

test("bearing wear: alert, drawer, approve and dispatch with 2 bearings reserved", async ({ page, request }) => {
  const clean = await noConsoleErrors(page);
  await page.goto("/en/assets");
  await expect(page.getByTestId("pulse-kpis")).toContainText("20");
  await expect(page.getByTestId("asset-KDC-CH-01")).toBeVisible();

  expect((await request.post(`${API}/demo/stories/bearing`, { data: { rampMinutes: 1 } })).ok()).toBeTruthy();
  await expect.poll(async () => (await activeAlertFor(request, "KDC-CH-01"))?.severity, { timeout: 4 * 60_000, intervals: [5000] }).toBe("CRITICAL");
  const alert = (await activeAlertFor(request, "KDC-CH-01"))!;

  // The toast shows on any screen; open the alert from the alerts page.
  await page.goto("/en/alerts");
  await page.getByTestId(`alert-${alert.code}`).click();
  const drawer = page.getByTestId("alert-drawer");
  await expect(drawer.getByTestId("diagnosis")).toBeVisible();
  await expect(drawer.getByTestId("work-order")).toContainText("Motor Bearing 6309-2RS");
  await drawer.getByTestId("alert-by").fill("E2E Supervisor");
  await drawer.getByTestId("approve").click();
  await expect(drawer.getByTestId("open-ticket")).toContainText("TKT-");
  await expect(drawer.locator('[data-step="dispatched"]')).toHaveAttribute("data-done", "true");

  const detail = await (await request.get(`${API}/alerts/${alert.code}`)).json();
  const bearing = detail.ticketDetail.parts.find((p: { nameEn: string }) => p.nameEn === "Motor Bearing 6309-2RS");
  expect(bearing.reserved).toBe(2);

  await page.goto("/en/assets/KDC-CH-01");
  await expect(page.getByTestId("signal-chart")).toBeVisible();
  await expect(page.getByTestId("drivers")).toContainText("Vibration");
  clean();
});

test("autopilot dispatches a blocked drain with no click", async ({ page, request }) => {
  await page.goto("/en/alerts");
  await page.getByTestId("autonomy").getByRole("radio", { name: "Autopilot" }).click();
  await expect(page.getByTestId("autonomy")).toContainText("on its own");

  expect((await request.post(`${API}/demo/stories/drain`, { data: { rampMinutes: 1 } })).ok()).toBeTruthy();
  await expect.poll(async () => (await activeAlertFor(request, "KDC-CRAC-01"))?.state, { timeout: 4 * 60_000, intervals: [5000] }).toBe("TICKETED");
  const alert = (await activeAlertFor(request, "KDC-CRAC-01"))!;
  await expect(page.getByTestId(`alert-${alert.code}`)).toContainText("TKT-");
});
