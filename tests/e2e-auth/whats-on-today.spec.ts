import { expect, test } from "@playwright/test";
import { addEventsBy, logIn, sql } from "./helpers";

// "Today" on What's on shows only what's on now or later today: an event
// that's over is left off, and one with no end time is over an hour and a
// half after it starts. Uses a mandir no other test looks at.
const SLUG = "sanatan-dharma-mandal-and-hindu-community-centre-cardiff";

const london = (at: Date, part: "date" | "time") =>
  part === "date"
    ? new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(at)
    : new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London",
        hour: "2-digit",
        minute: "2-digit",
      }).format(at);

test("Today leaves off what's already over", async ({ page }) => {
  test.setTimeout(90_000);
  const now = Date.now();
  const earlier = new Date(now - 3 * 3_600_000);
  const onNow = new Date(now - 3_600_000);
  const later = new Date(now + 2 * 3_600_000);
  const today = london(new Date(now), "date");
  test.skip(
    london(earlier, "date") !== today || london(later, "date") !== today,
    "needs a time of day with three hours either side",
  );

  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  sql(`delete from public.events where mandir_id = '${id}' and title like 'E2E Today%';
    insert into public.events (mandir_id, title, starts_at, status) values
      ('${id}', 'E2E Today morning havan', '${earlier.toISOString()}', 'published'),
      ('${id}', 'E2E Today bhajan sandhya', '${onNow.toISOString()}', 'published')`);

  // The committee adds tonight's event, which refreshes What's on too.
  const email = `today-${Date.now()}@example.com`;
  await logIn(page, email);
  sql(`insert into public.mandir_admins (mandir_id, user_id, consented_at)
    select '${id}', id, now() from auth.users where email = '${email}'
    on conflict do nothing`);
  await page.goto(`/manage/${SLUG}`);
  await addEventsBy(page, "Type it in");
  await page.getByLabel("What's happening?").fill("E2E Today evening katha");
  await page.getByLabel("Date").fill(today);
  await page.getByLabel("Starts").fill(london(later, "time"));
  await page.getByRole("button", { name: "Add event", exact: true }).click();
  await expect(page.getByText("Added.")).toBeVisible();

  await page.goto(`/whats-on?when=today&mandirs=${SLUG}`);
  const rows = page.getByRole("article");
  // On later today, and on now (started an hour ago, no end time given).
  await expect(
    rows.filter({ hasText: "E2E Today evening katha" }),
  ).toBeVisible();
  await expect(
    rows.filter({ hasText: "E2E Today bhajan sandhya" }),
  ).toBeVisible();
  // Started three hours ago with no end time: over.
  await expect(rows.filter({ hasText: "E2E Today morning havan" })).toHaveCount(
    0,
  );

  sql(`delete from public.events where mandir_id = '${id}' and title like 'E2E Today%';
    delete from public.mandir_admins where mandir_id = '${id}'`);
});
