import { expect, test } from "@playwright/test";
import { mayFillTimes } from "../../lib/daily-times";
import { londonDate } from "../../lib/london";
import { createRobotClient } from "../../lib/supabase/robot";
import type { CheckResult } from "../../lib/website-check";
import { syncWebsite, type Connection } from "../../lib/website-connect";
import { eventsFromIcs } from "../../lib/website-events";
import { logIn, sql } from "./helpers";

// "What Toran did for you" (decision 0041): what Toran did to a committee's
// page to follow its website, and the times it took from it, listed for
// the committee with a way to undo each; and what they undo stays undone
// on the nights after. The website's calendar is made up here (tests
// can't reach real websites); everything after it is the real thing.
// Uses a mandir no other test looks at.

const SLUG = "leicester-shri-siva-murugan-temple";
const WEBSITE = "https://siva-e2e.example/";

const ymd = (days: number) =>
  londonDate(new Date(Date.now() + days * 86_400_000)).replaceAll("-", "");

function calendar(bhajan: boolean): CheckResult {
  const ics = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "UID:havan@did-e2e",
    "SUMMARY:E2E Did Havan",
    `DTSTART;TZID=Europe/London:${ymd(10)}T100000`,
    "END:VEVENT",
    ...(bhajan
      ? [
          "BEGIN:VEVENT",
          "UID:bhajan@did-e2e",
          "SUMMARY:E2E Did Bhajan Sandhya",
          `DTSTART;TZID=Europe/London:${ymd(12)}T190000`,
          "END:VEVENT",
        ]
      : []),
    "END:VCALENDAR",
  ].join("\r\n");
  return {
    outcome: "found",
    events: eventsFromIcs(ics, `${WEBSITE}feed.ics`),
    documents: [],
    pagesRead: 1,
    texts: [],
    notes: [],
  };
}

test("a committee sees what Toran did and undoes it, and it stays undone", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  const clear = () =>
    sql(`delete from public.events where mandir_id = '${id}' and title like 'E2E Did%';
      delete from public.autopilot_actions where mandir_id = '${id}';
      delete from public.website_connections where mandir_id = '${id}';
      update public.mandirs set aarti_times = null, opening_hours = null, times_from = null
        where id = '${id}'`);
  clear();
  sql(`update public.mandirs set status = 'claimed' where id = '${id}';
    insert into public.website_connections (mandir_id, website, auto_publish, auto_publish_chosen)
      values ('${id}', '${WEBSITE}', true, true)`);
  const mandir = {
    id,
    slug: SLUG,
    name: "Shri Siva Murugan",
    town: "Leicester",
  };
  const connection: Connection = {
    mandir_id: id,
    website: WEBSITE,
    auto_publish: true,
    read_posters: false,
  };
  const night = (bhajan: boolean) =>
    syncWebsite(db!, mandir, connection, {
      check: async () => calendar(bhajan),
    });
  const status = (title: string) =>
    sql(`select string_agg(status, ',') from public.events
           where mandir_id = '${id}' and title = '${title}'`);

  // Night 1 adds both; the bhajan then drops off the website for two
  // nights, so Toran cancels it.
  await night(true);
  await night(false);
  await night(false);
  expect(status("E2E Did Havan")).toBe("published");
  expect(status("E2E Did Bhajan Sandhya")).toBe("cancelled");
  // And it took the mandir's times from its website.
  sql(`update public.mandirs set times_from = 'website',
      aarti_times = '[{"name": "Sandhya aarti", "time": "19:00"}]' where id = '${id}';
    insert into public.autopilot_actions (mandir_id, kind, title)
      values ('${id}', 'times', 'Opening and aarti times')`);

  const email = `did-${Date.now()}@example.com`;
  await logIn(page, email);
  sql(`insert into public.mandir_admins (mandir_id, user_id, consented_at)
    select '${id}', id, now() from auth.users where email = '${email}'
    on conflict do nothing`);
  await page.goto(`/manage/${SLUG}`);
  const card = page.getByRole("region", { name: /^What Toran did for you/ });
  const row = (title: string) =>
    card.getByRole("listitem").filter({ hasText: title });
  await expect(row("E2E Did Havan")).toContainText("Added from your website");
  await expect(row("E2E Did Bhajan Sandhya")).toContainText(
    "Cancelled: your website stopped listing it",
  );
  await expect(row("Opening and aarti times")).toContainText(
    "Filled in from your website",
  );

  page.on("dialog", (dialog) => dialog.accept());
  // Take the havan off, put the bhajan back, take the times off.
  await row("E2E Did Havan")
    .getByRole("button", { name: /^Take it off\W+E2E Did Havan$/ })
    .click();
  await expect(page.getByText("Undone.").first()).toBeVisible();
  await row("E2E Did Bhajan Sandhya")
    .getByRole("button", { name: /^Put it back\W+E2E Did Bhajan Sandhya$/ })
    .click();
  await expect(page.getByText("Undone.").first()).toBeVisible();
  await row("Opening and aarti times")
    .getByRole("button", { name: /^Take them off/ })
    .click();
  await expect(page.getByText("Undone.").first()).toBeVisible();
  await expect(card).toHaveCount(0);

  expect(status("E2E Did Havan")).toBe("removed");
  expect(status("E2E Did Bhajan Sandhya")).toBe("published");
  const times = sql(
    `select coalesce(times_from, '-') || '|' || coalesce(aarti_times::text, '-')
       from public.mandirs where id = '${id}'`,
  );
  expect(times).toBe("declined|-");
  expect(
    mayFillTimes({
      times_from: "declined",
      opening_hours: null,
      aarti_times: null,
    }),
  ).toBe(false);

  // The next nights leave them as the committee made them: the havan the
  // website still lists isn't added again, the bhajan it doesn't list
  // stays on.
  await night(false);
  await night(false);
  expect(status("E2E Did Havan")).toBe("removed");
  expect(status("E2E Did Bhajan Sandhya")).toBe("published");

  clear();
  sql(`delete from public.mandir_admins where mandir_id = '${id}';
    update public.mandirs set status = 'listed' where id = '${id}'`);
});
