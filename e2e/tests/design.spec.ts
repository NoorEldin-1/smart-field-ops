import { expect, test } from "@playwright/test";
import { noConsoleErrors, resetDemo } from "./helpers";

const PAGES = ["/en", "/en/tickets", "/en/report", "/en/approvals", "/en/store", "/en/technicians", "/en/settings", "/en/r/DAT", "/ar", "/ar/tickets"];

test.beforeEach(async ({ request }) => resetDemo(request));

for (const p of PAGES) {
  test(`renders ${p} with the design fonts and no errors`, async ({ page }) => {
    const check = await noConsoleErrors(page);
    await page.goto(p);
    await expect(page.locator("h1").first()).toBeVisible();
    const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    expect(font).toMatch(/Geist|Plex/);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `test-results/shots/${p.replace(/\//g, "_")}.png`, fullPage: true });
    check();
  });
}

test("the screen never names the AI provider", async ({ page }) => {
  for (const p of ["/en", "/en/settings", "/ar/settings"]) {
    await page.goto(p);
    await expect(page.locator("body")).not.toContainText(/Claude|Anthropic|OpenAI|Whisper|GPT/i);
  }
});
