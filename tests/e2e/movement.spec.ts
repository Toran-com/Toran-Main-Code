import { expect, test } from "@playwright/test";

// What moves (decision 0053), and how to stop it: the phone's own setting,
// or "Less movement" in Toran's menu.
const running =
  "document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().iterations === Infinity).length";

test.describe("with movement", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("a festival's poster comes to life, and stops from the menu", async ({
    page,
  }) => {
    await page.goto("/diwali");
    const live = page.locator(".poster-live");
    await expect(live).toHaveAttribute("data-run", "true");
    expect(await page.evaluate(running)).toBeGreaterThan(0);

    await page.locator("summary", { hasText: "Menu" }).click();
    const still = page.getByRole("switch", { name: "Less movement" });
    await still.click();
    await expect(still).toHaveAttribute("aria-checked", "true");
    await expect.poll(() => page.evaluate(running)).toBe(0);

    // Remembered: the next page keeps its still drawing.
    await page.goto("/holi");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "less");
    await page.waitForLoadState("networkidle");
    await expect(live).toHaveCount(0);

    await page.locator("summary", { hasText: "Menu" }).click();
    await still.click();
    await expect(page.locator("html")).not.toHaveAttribute("data-motion");
  });

  test("the home page's sky moves, and its headline still reads as one", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "What's on at mandirs near you",
      }),
    ).toBeVisible();
    expect(await page.evaluate(running)).toBeGreaterThan(0);
  });
});

test.describe("on a phone that asks for less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("nothing moves by itself", async ({ page }) => {
    for (const path of ["/", "/diwali"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await page.evaluate(running), path).toBe(0);
      await expect(page.locator(".poster-live")).toHaveCount(0);
    }
  });
});
