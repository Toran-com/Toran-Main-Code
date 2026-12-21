import { expect, test } from "@playwright/test";
import { followLoginLink, latestLoginLink, sql } from "./helpers";

// "Log in" on every page, and the two doors it opens (decision 0020).
// Family accounts are switched on for this test build
// (NEXT_PUBLIC_FAMILY_ACCOUNTS in .github/workflows/database.yml), and on
// the live site by the same variable in Vercel.
const FAMILY = process.env.NEXT_PUBLIC_FAMILY_ACCOUNTS === "on";
const SLUG = "geeta-bhavan-leicester";

test("Log in in the header opens a door for everyone and one for mandirs", async ({
  page,
}) => {
  await page.goto("/festivals");
  await page.getByRole("link", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", {
      name: FAMILY ? "Create your free account" : "Your mandirs and your plan",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Put your mandir's events on Toran" }),
  ).toBeVisible();
  // Creating a mandir's account comes first on its door.
  await page
    .getByRole("link", { name: "Create your mandir's account, free" })
    .click();
  await expect(page).toHaveURL(/\/join$/);
});

test("someone looking after a mandir gets one door, back to that mandir", async ({
  page,
}) => {
  // With the family door first, its link went to My Toran instead and the
  // mandir was lost on the way.
  await page.goto(`/mandirs/${SLUG}/claim`);
  await expect(
    page.getByRole("heading", { name: "Look after your mandir's page" }),
  ).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(1);
  const email = `committee-${Date.now()}@example.com`;
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a login link" }).click();
  await expect(page.getByText("Check your email")).toBeVisible();
  await followLoginLink(page, await latestLoginLink(email));
  await expect(page).toHaveURL(new RegExp(`/mandirs/${SLUG}/claim`));
});

test("a family's mandirs and plan follow them to another device", async ({
  browser,
}) => {
  test.skip(!FAMILY, "family accounts are off in this build");
  test.setTimeout(120_000);
  const email = `family-${Date.now()}@example.com`;

  // On the phone: follow a mandir without an account, then log in from
  // the family door.
  const phone = await browser.newPage();
  await phone.goto(`/mandirs/${SLUG}`);
  await phone.getByRole("button", { name: "Follow", exact: true }).click();
  await phone.goto("/login");
  await phone.getByLabel("Your email").fill(email);
  await phone.getByRole("button", { name: "Email me a link" }).click();
  await expect(phone.getByText("Check your email")).toBeVisible();
  await followLoginLink(phone, await latestLoginLink(email));
  await expect(phone).toHaveURL(/\/my$/);
  // Nothing goes on the account until the family agrees, with a box of
  // its own that starts unticked.
  const agree = phone.getByLabel(/I agree to Toran keeping the mandirs/);
  await expect(agree).not.toBeChecked();
  await phone.getByRole("button", { name: "Save to my account" }).click();
  await expect(agree).toBeVisible();
  expect(
    sql(`select count(*) from public.family_saved s
      join auth.users u on u.id = s.user_id where u.email = '${email}'`),
  ).toBe("0");
  await agree.check();
  await phone.getByRole("button", { name: "Save to my account" }).click();
  await expect(
    phone.getByText("Saved to your account, on every device"),
  ).toBeVisible();
  // The account now holds it, and when they agreed.
  await expect
    .poll(() =>
      sql(`select array_to_string(following, ',') from public.family_saved s
        join auth.users u on u.id = s.user_id where u.email = '${email}'`),
    )
    .toBe(SLUG);
  expect(
    sql(`select consented_at > now() - interval '5 minutes' from public.family_saved s
      join auth.users u on u.id = s.user_id where u.email = '${email}'`),
  ).toBe("t");

  // On a laptop, logging in brings it across. (Wait for the second
  // email: the first link has been used.)
  const first = await latestLoginLink(email);
  const laptop = await browser.newPage();
  await laptop.goto("/login");
  await laptop.getByLabel("Your email").fill(email);
  await laptop.getByRole("button", { name: "Email me a link" }).click();
  await expect(laptop.getByText("Check your email")).toBeVisible();
  let second = first;
  await expect
    .poll(async () => (second = await latestLoginLink(email)), {
      timeout: 20_000,
    })
    .not.toBe(first);
  await followLoginLink(laptop, second);
  await expect(laptop).toHaveURL(/\/my$/);
  // Agreed already, so no need to ask again.
  await expect(
    laptop.getByText("Saved to your account, on every device"),
  ).toBeVisible();
  await expect(laptop.getByLabel(/I agree to Toran keeping/)).toHaveCount(0);
  await laptop.goto(`/mandirs/${SLUG}`);
  const following = laptop.getByRole("button", { name: "Following" });
  await expect(following).toBeVisible();
  // Unfollowed on the laptop: gone from the phone too.
  await following.click();
  await expect
    .poll(() =>
      sql(`select cardinality(following) from public.family_saved s
        join auth.users u on u.id = s.user_id where u.email = '${email}'`),
    )
    .toBe("0");
  await phone.goto(`/mandirs/${SLUG}`);
  await expect(
    phone.getByRole("button", { name: "Follow", exact: true }),
  ).toBeVisible();

  // The phone loses its signal while following: no error, and the save
  // goes through once it's back online.
  const errors: string[] = [];
  phone.on("pageerror", (e) => errors.push(e.message));
  // Once this page has read the account (a server action), so it's
  // keeping the lists in step.
  const synced = phone.waitForResponse(
    (r) =>
      r.request().method() === "POST" && !!r.request().headers()["next-action"],
  );
  await phone.reload();
  await synced;
  await phone.context().setOffline(true);
  await phone.getByRole("button", { name: "Follow", exact: true }).click();
  await phone.waitForTimeout(1500);
  expect(
    sql(`select cardinality(following) from public.family_saved s
      join auth.users u on u.id = s.user_id where u.email = '${email}'`),
  ).toBe("0");
  await phone.context().setOffline(false);
  await expect
    .poll(
      () =>
        sql(`select array_to_string(following, ',') from public.family_saved s
        join auth.users u on u.id = s.user_id where u.email = '${email}'`),
      { timeout: 15_000 },
    )
    .toBe(SLUG);
  expect(errors).toEqual([]);

  // The account page says what's saved, and the family can close it.
  await phone.goto("/account");
  await expect(
    phone.getByRole("heading", { name: "Saved to your account" }),
  ).toBeVisible();
  await expect(phone.getByText(/You agreed to this on/)).toBeVisible();
  // The page can still shift as it finishes loading (slower in CI), so a
  // first tap may miss: tick until it's ticked.
  const sure = phone.getByLabel(/I'm sure: close my account/);
  await expect(async () => {
    await sure.check();
    await expect(sure).toBeChecked({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await phone.getByRole("button", { name: "Close my account" }).click();
  await expect(phone).toHaveURL(/\/login\?closed=1$/);
  await expect(phone.getByText("Your account is closed")).toBeVisible();
  expect(sql(`select count(*) from auth.users where email = '${email}'`)).toBe(
    "0",
  );
  await phone.close();
  await laptop.close();
});
