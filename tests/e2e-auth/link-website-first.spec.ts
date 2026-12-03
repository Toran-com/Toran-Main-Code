import { expect, test } from "@playwright/test";
import { logIn, sql } from "./helpers";

// A committee whose mandir has a website starts by linking it (decision
// 0032): the first thing on its page, saying what Toran reads and why
// that's safe, and the next step on its account page, until it's done.
// Uses a mandir no other test looks at.

const SLUG = "iskcon-birmingham";

test("linking the website is a committee's first step", async ({ page }) => {
  test.setTimeout(90_000);
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  sql(`delete from public.website_connections where mandir_id = '${id}';
    update public.mandirs set status = 'claimed', website = 'https://iskconbirmingham.org/'
      where id = '${id}'`);
  const email = `first-step-${Date.now()}@example.com`;
  await logIn(page, email, "/account");
  sql(`insert into public.mandir_admins (mandir_id, user_id, consented_at)
    select '${id}', id, now() from auth.users where email = '${email}'`);

  // The account page points straight at it.
  await page.goto("/account");
  await expect(page.getByText("Link your website").first()).toBeVisible();

  await page.goto(`/manage/${SLUG}`);
  const first = page.getByRole("region", { name: "Link your website" });
  await expect(first).toBeVisible();
  await expect(first).toContainText("Start here");
  await expect(first).toContainText(
    "It only reads the pages anyone can see. No passwords, and nothing on your website changes.",
  );
  await expect(first).toContainText(
    "The events it finds go straight on your page",
  );
  await expect(first).toContainText("You can stop it at any time.");
  // Not said twice in the to-do list.
  await expect(
    page.getByRole("region", { name: "To do" }).getByText("Link your website"),
  ).toHaveCount(0);

  // The button opens "Connect your website" with the address filled in.
  await first.getByRole("link", { name: "Link iskconbirmingham.org" }).click();
  const sheet = page.getByRole("dialog", { name: "Connect your website" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("textbox").first()).toHaveValue(
    /iskconbirmingham\.org/,
  );
  await page.keyboard.press("Escape");

  // Linked: the card has done its job.
  sql(`insert into public.website_connections (mandir_id, website, connected_by)
    select '${id}', 'https://iskconbirmingham.org/', id from auth.users where email = '${email}'`);
  await page.goto(`/manage/${SLUG}`);
  await expect(
    page.getByRole("region", { name: "Link your website" }),
  ).toHaveCount(0);

  sql(`delete from public.website_connections where mandir_id = '${id}';
    delete from public.mandir_admins where mandir_id = '${id}';
    update public.mandirs set status = 'listed' where id = '${id}'`);
});
