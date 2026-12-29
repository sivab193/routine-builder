import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch();
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(process.env.OFFLINE_TEST_URL ?? "http://127.0.0.1:3002");
  await expect(
    page.getByRole("heading", { name: "A little better, every day." }),
  ).toBeVisible();
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    const assets = Array.from(
      document.querySelectorAll('script[src],link[rel="stylesheet"]'),
    ).map((el) => el.src || el.href);
    registration.active.postMessage({ type: "CACHE_ASSETS", urls: assets });
  });
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const cache = await caches.open("routine-shell-v1");
        const keys = await cache.keys();
        return keys.filter((k) => k.url.includes("/_next/static/")).length;
      }),
    )
    .toBeGreaterThan(3);
  await page
    .getByRole("button", { name: "Add 250 ml water", exact: true })
    .click();
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "A little better, every day." }),
  ).toBeVisible();
  await expect(page.locator(".water-row")).toContainText("0.25");
  await page.getByRole("button", { name: "My trackers", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "My trackers." }),
  ).toBeVisible();
  console.log(
    "PASS production PWA reloads and retains logging/navigation offline",
  );
  await context.close();
} finally {
  await browser.close();
}
