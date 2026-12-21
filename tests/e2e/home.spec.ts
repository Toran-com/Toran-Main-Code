import { expect, test } from "@playwright/test";

test("home page says what Toran is, and not that it is coming soon", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Toran/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "What's on at mandirs near you",
  );
  await expect(page.getByText("Coming soon")).toHaveCount(0);
  // Two buttons and nothing more under the headline: the kinds of event
  // are on What's on, not here (Milan, 17 November 2026).
  await expect(
    page.getByRole("navigation", { name: "Type of event" }),
  ).toHaveCount(0);
});

test("the main button goes to What's on, asking where you are the first time", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Find events near me" }).click();
  await expect(page).toHaveURL(/\/whats-on\?pick=1$/);
  await expect(
    page.getByRole("dialog", { name: "Where are you?" }),
  ).toBeVisible();
  // Once a place is chosen, it goes straight there.
  await page.evaluate(() =>
    localStorage.setItem("toran:place", '{"near":"LE4","within":15}'),
  );
  await page.goto("/");
  await page.getByRole("link", { name: "Find events near me" }).click();
  await expect(page).toHaveURL(/\/whats-on\?near=LE4/);
});

test("text is at least 17px", async ({ page }) => {
  await page.goto("/");
  const size = await page
    .getByText("Events and seva at UK mandirs")
    .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size).toBeGreaterThanOrEqual(17);
});

test("shared links get a preview picture", async ({ page, request }) => {
  await page.goto("/");
  const image = await page
    .locator('meta[property="og:image"]')
    .getAttribute("content");
  expect(image).toBeTruthy();
  const response = await request.get(new URL(image!).pathname);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/png");
});

test("“See how Toran works” changes the laptop's phone as you scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const story = page.locator(".story");
  await expect(
    page.getByRole("heading", { level: 2, name: "See how Toran works" }),
  ).toBeVisible();
  // Every step says in words what its button does, with a way to try it.
  const steps = page.locator("[data-story-step]");
  await expect(steps).toHaveCount(6);
  await expect(
    steps.nth(3).getByRole("link", { name: "Find your mandir" }),
  ).toHaveAttribute("href", "/mandirs");

  // Bring the fourth step into view: the phone shows a mandir to follow,
  // and only that screen.
  const stage = page.locator(".story-stage");
  await steps.nth(3).locator("h3").scrollIntoViewIfNeeded();
  await expect(story).toHaveAttribute("data-active", "3");
  await expect(stage.locator('[data-screen="3"]')).toBeVisible();
  for (const other of [0, 1, 2, 4, 5]) {
    await expect(stage.locator(`[data-screen="${other}"]`)).toBeHidden();
  }
  // The phone is a picture: screen readers get the steps' words instead.
  await expect(stage).toHaveAttribute("aria-hidden", "true");
});

test("on a laptop, “See how Toran works” scrolls freely, with no dots and a way past", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const story = page.locator(".story");
  // No dots that look like buttons.
  await expect(page.locator(".story-dot")).toHaveCount(0);
  // A way past the steps for anyone who doesn't want them.
  await expect(
    page.getByRole("link", { name: "Skip the steps" }),
  ).toHaveAttribute("href", "#story-end");
  await expect(page.locator("#story-end")).toHaveCount(1);

  // Nothing holds the scroll back: a big scroll over the steps moves the
  // page a long way, straight past several of them.
  await page.locator("[data-story-step]").first().scrollIntoViewIfNeeded();
  await expect(story).toHaveAttribute("data-active", "0");
  const before = await page.evaluate(() => window.scrollY);
  await page.mouse.move(400, 400);
  await page.mouse.wheel(0, 1600);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(before + 1000);
  await expect
    .poll(async () => Number(await story.getAttribute("data-active")))
    .toBeGreaterThanOrEqual(2);
});

test("on a phone, each step of “See how Toran works” has its own phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/");
  await expect(page.locator(".story-stage")).toBeHidden();
  const steps = page.locator("[data-story-step]");
  for (let i = 0; i < 6; i++) {
    const step = steps.nth(i);
    await step.scrollIntoViewIfNeeded();
    // Its own screen, and no other.
    await expect(step.locator(`[data-screen="${i}"]`)).toBeVisible();
    await expect(step.locator("[data-screen]")).toHaveCount(1);
    // The phone never covers the step's words.
    const phone = await step.locator(".story-phone").boundingBox();
    const title = await step.locator("h3").boundingBox();
    expect(phone!.y + phone!.height).toBeLessThanOrEqual(title!.y);
  }
});
