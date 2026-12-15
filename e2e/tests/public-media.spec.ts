import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { photo, resetDemo } from "./helpers";

// A fake microphone, so the voice recorder really runs in CI.
test.use({
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
  permissions: ["microphone"],
});

test.beforeEach(async ({ request }) => resetDemo(request));

test("public form records a voice note and sends photos, a video and a PDF", async ({ page }) => {
  await page.goto("/en/r/DAT");
  await page.getByTestId("public-photo").setInputFiles([
    { name: "leak.png", mimeType: "image/png", buffer: readFileSync(photo("leak.png")) },
    { name: "clip.mp4", mimeType: "video/mp4", buffer: Buffer.from("fake video") },
    { name: "plan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") },
  ]);
  await expect(page.locator(".media-item")).toHaveCount(3);
  await expect(page.getByText("3 files added")).toBeVisible();

  await page.getByRole("button", { name: "Record a voice note" }).click();
  await expect(page.getByText(/Voice note · 0:0[1-9]/)).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Stop recording" }).click();
  await expect(page.locator("audio.voice-preview")).toBeVisible();

  const sent = page.waitForResponse((r) => r.url().includes("/public/reports"));
  await page.getByRole("button", { name: "Send report" }).click();
  expect((await sent).status()).toBe(201);
  await expect(page.getByTestId("public-done")).toContainText(/TKT-\d{4}-\d{3}/);
});

test("a file that is not media or PDF gets a clear message", async ({ page }) => {
  await page.goto("/en/r/DAT");
  await page.getByTestId("public-photo").setInputFiles({ name: "setup.exe", mimeType: "application/x-msdownload", buffer: Buffer.from("MZ") });
  await expect(page.locator(".pub-card [role=alert]")).toContainText("setup.exe is not a photo, video, voice note or PDF.");
  await expect(page.locator(".media-item")).toHaveCount(0);
});
