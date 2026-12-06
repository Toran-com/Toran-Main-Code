import { expect, test } from "@playwright/test";
import { logInAsAdmin, sql } from "./helpers";

// The outreach kit (decision 0043): a mandir with no committee, with what
// Toran already does for it, is on /ops/outreach with a message ready to
// copy and a sheet to print, each saying only what's true. Uses a mandir no
// other test looks at.

const SLUG = "shree-swaminarayan-mandir-kingsbury";

test("a Toran admin has a pitch ready for each mandir with no committee", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  const name = sql(`select name from public.mandirs where id = '${id}'`);
  const clear = () =>
    sql(`delete from public.events where mandir_id = '${id}' and title like 'E2E Outreach%';
      delete from public.daily_counts where path like '/mandirs/${SLUG}%';
      delete from public.mandir_admins where mandir_id = '${id}';
      update public.mandirs set status = 'listed' where id = '${id}'`);
  clear();
  sql(`insert into public.events (mandir_id, title, starts_at, status, origin) values
      ('${id}', 'E2E Outreach Satsang', now() + interval '4 days', 'published', 'website'),
      ('${id}', 'E2E Outreach Katha', now() + interval '11 days', 'published', 'website');
    insert into public.daily_counts (day, path, metric, count) values
      (current_date, '/mandirs/${SLUG}', 'view', 140),
      (current_date, '/mandirs/${SLUG}', 'ask', 2)`);

  await logInAsAdmin(page, `outreach-${Date.now()}@example.com`);
  await page.goto("/ops/outreach");
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row).toContainText("2 upcoming events");
  await expect(row).toContainText("140 views in 30 days");
  await row.getByRole("link", { name: /^Pitch\W+/ }).click();

  const whatsapp = page.getByRole("region", { name: "WhatsApp message" });
  await expect(whatsapp).toContainText(`${name} is already on Toran`);
  await expect(whatsapp).toContainText(
    `Toran lists 2 upcoming events at ${name}, all read from your own website.`,
  );
  await expect(whatsapp).toContainText(
    `2 families have asked for ${name}'s events to be on Toran.`,
  );
  await expect(whatsapp).toContainText(`/join?mandir=${SLUG}`);
  // Nobody follows it yet, so it doesn't say so.
  await expect(whatsapp).not.toContainText("follow");
  await expect(
    whatsapp.getByRole("link", { name: /Open in WhatsApp/ }),
  ).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=Namaste/);
  await expect(
    page
      .getByRole("region", { name: "Email" })
      .getByText(`Subject: ${name} is already on Toran`),
  ).toBeVisible();

  // The sheet to print, with a code to join.
  await page.getByRole("link", { name: "Open the sheet to print" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(
    page.getByRole("img", {
      name: new RegExp(`QR code for .*/join\\?mandir=${SLUG}`),
    }),
  ).toBeVisible();

  // Once it has a committee, it's off the list.
  sql(`insert into public.mandir_admins (mandir_id, user_id)
    select '${id}', id from auth.users limit 1`);
  await page.goto("/ops/outreach");
  await expect(
    page.getByRole("listitem").filter({ hasText: name }),
  ).toHaveCount(0);

  clear();
});
