import { expect, test } from "@playwright/test";
import { BUDGET, ownDownloadsOnly, pageWeight } from "../speed";

for (const path of [
  "/",
  "/mandirs",
  "/festivals",
  "/whats-on",
  "/my",
  "/login",
  "/how-its-built",
  "/demo/poster",
]) {
  test(`${path} stays within the speed budget`, async ({ page }) => {
    await ownDownloadsOnly(page);
    await page.goto(path);
    const weight = await pageWeight(page);
    expect(weight.js, `JavaScript on ${path} (KB)`).toBeLessThanOrEqual(
      BUDGET.js,
    );
    expect(weight.total, `Everything on ${path} (KB)`).toBeLessThanOrEqual(
      BUDGET.total,
    );
  });
}

// The home page's welcome has a picture for each part of the day
// (html[data-sky]), so its weight mustn't depend on when it's opened.
for (const [sky, hour] of [
  ["dawn", 6],
  ["day", 12],
  ["dusk", 17],
  ["night", 22],
] as const) {
  test(`the home page stays within it at ${sky}`, async ({ page }) => {
    await page.addInitScript((h) => {
      Date.prototype.getHours = () => h;
    }, hour);
    await ownDownloadsOnly(page);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-sky", sky);
    const weight = await pageWeight(page);
    expect(weight.total, `Everything on / at ${sky} (KB)`).toBeLessThanOrEqual(
      BUDGET.total,
    );
  });
}
