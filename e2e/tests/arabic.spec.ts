import { expect, test } from "@playwright/test";
import { noConsoleErrors, resetDemo } from "./helpers";

// Every screen in Arabic: right to left, no missing translation (next-intl logs MISSING_MESSAGE as an
// error), and nothing wider than the screen. Runs on desktop and on the mobile project.
const SCREENS = ["/ar", "/ar/tickets", "/ar/assets", "/ar/assets/KDC-CH-01", "/ar/alerts", "/ar/labs", "/ar/labs?lab=demo", "/ar/approvals", "/ar/store", "/ar/technicians", "/ar/settings", "/ar/report", "/ar/r/DAT"];

test.beforeAll(async ({ request }) => resetDemo(request));

for (const path of SCREENS) {
  test(`arabic: ${path}`, async ({ page }) => {
    const clean = await noConsoleErrors(page);
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("h1").first()).toBeVisible();
    await page.waitForTimeout(1500); // live pages never go network-idle (SSE)
    // The page clips overflow, so look for visible elements that stick out instead of at scrollWidth.
    const outside = await page.evaluate(() => {
      const w = window.innerWidth;
      return [...document.querySelectorAll("body *")]
        .filter((e) => !e.closest(".copilot,.toast,.drawer,.scrim,.dd-menu,canvas,[aria-hidden=true]"))
        .filter((e) => {
          const r = e.getBoundingClientRect();
          const cs = getComputedStyle(e);
          return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && (r.right > w + 1 || r.left < -1) && !e.closest("[style*='overflow'],.nav,.scroll-x,table");
        })
        .slice(0, 5)
        .map((e) => `${e.tagName.toLowerCase()}.${(e.className || "").toString().split(" ")[0]} ${Math.round(e.getBoundingClientRect().left)}..${Math.round(e.getBoundingClientRect().right)}`);
    });
    expect(outside).toEqual([]);
    clean();
  });
}
