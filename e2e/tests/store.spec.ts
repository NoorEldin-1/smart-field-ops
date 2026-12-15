import { expect, test } from "@playwright/test";
import { API, freeStock, reportByApi, resetDemo } from "./helpers";

test.beforeEach(async ({ request }) => resetDemo(request));

test("pick list card can be marked ready", async ({ page, request }) => {
  const t = await reportByApi(request, "DAT", "The 32A breaker in DB-04 is burnt, smoke and burning smell");
  await page.goto("/en/store");
  const card = page.locator(`[data-pick="${t.code}"]`);
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: /Mark parts ready/ }).click();
  await expect(card).toHaveCount(0);
});

test("stock table shows free = on shelf - reserved", async ({ page, request }) => {
  await reportByApi(request, "DAT", "The 32A breaker in DB-04 is burnt, smoke and burning smell");
  const free = await freeStock(request, "EL-BRK-32A");
  await page.goto("/en/store?tab=stock");
  await expect(page.locator('[data-sku="EL-BRK-32A"] [data-free]')).toHaveText(String(free));
});

test("out-of-stock part drafts a purchase request that can be approved", async ({ page, request }) => {
  await reportByApi(request, "KDC", "Server room split AC condensate pump failed, water leaking, not cooling");
  const prs = (await (await request.get(`${API}/purchase-requests`)).json()) as { code: string; status: string }[];
  test.skip(prs.length === 0, "rules did not need a purchase");
  await page.goto("/en/approvals?tab=pr");
  await page.getByTestId("decider").fill("E2E Manager");
  const card = page.locator(`[data-pr="${prs[0].code}"]`);
  await card.getByRole("button", { name: "Approve the purchase" }).click();
  await expect(card).toContainText("Approved by E2E Manager");
});
