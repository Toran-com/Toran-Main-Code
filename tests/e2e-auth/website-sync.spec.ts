import { expect, test } from "@playwright/test";
import { createRobotClient } from "../../lib/supabase/robot";
import type { CheckResult } from "../../lib/website-check";
import { syncWebsite, type Connection } from "../../lib/website-connect";
import { eventsFromIcs } from "../../lib/website-events";
import { londonDate } from "../../lib/london";
import { sql } from "./helpers";

// Keeping a connected website and the mandir's page in step (decision
// 0033), against the real database, over several nights: what the
// website's calendar says each night is made up here (tests can't reach
// real websites), and everything after it is the real thing. Uses a mandir
// no other test looks at.
const SLUG = "gujarat-hindu-society-and-community-centre-preston";
const WEBSITE = "https://mandir.example/";

function inDays(days: number): Date {
  return new Date(Date.now() + days * 86_400_000);
}
const ymd = (d: Date) => londonDate(d).replaceAll("-", "");

// The website's calendar on a night: a weekly aarti since a month ago, and
// a one-off Diwali programme a fortnight away (if it's still listed).
function calendar({
  aartiTime = "190000",
  diwali = true,
}: { aartiTime?: string; diwali?: boolean } = {}): string {
  return [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "UID:aarti@e2e",
    "SUMMARY:E2E Sync Sandhya Aarti",
    `DTSTART;TZID=Europe/London:${ymd(inDays(-28))}T${aartiTime}`,
    "RRULE:FREQ=WEEKLY",
    "END:VEVENT",
    ...(diwali
      ? [
          "BEGIN:VEVENT",
          "UID:diwali@e2e",
          "SUMMARY:E2E Sync Diwali Programme",
          `DTSTART;TZID=Europe/London:${ymd(inDays(14))}T180000`,
          `DTEND;TZID=Europe/London:${ymd(inDays(14))}T210000`,
          "LOCATION:Main hall",
          "END:VEVENT",
        ]
      : []),
    "END:VCALENDAR",
  ].join("\r\n");
}

const night = (ics: string | null): CheckResult =>
  ics === null
    ? {
        outcome: "unreachable",
        events: [],
        documents: [],
        pagesRead: 0,
        texts: [],
        notes: [],
      }
    : {
        outcome: "found",
        events: eventsFromIcs(ics, `${WEBSITE}feed.ics`),
        documents: [],
        pagesRead: 1,
        texts: [],
        notes: [],
      };

test("a connected website and the mandir's page stay in step, night after night", async () => {
  test.setTimeout(60_000);
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  sql(`update public.mandirs set status = 'claimed' where slug = '${SLUG}'`);
  sql(`delete from public.events where title like 'E2E Sync%'`);
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  sql(`delete from public.website_connections where mandir_id = '${id}'`);
  sql(
    `insert into public.website_connections (mandir_id, website, auto_publish, auto_publish_chosen)
       values ('${id}', '${WEBSITE}', true, true)`,
  );
  const mandir = {
    id,
    slug: SLUG,
    name: "Gujarat Hindu Society",
    town: "Preston",
  };
  const connection: Connection = {
    mandir_id: id,
    website: WEBSITE,
    auto_publish: true,
    read_posters: false,
  };
  const run = (ics: string | null) =>
    syncWebsite(db!, mandir, connection, { check: async () => night(ics) });
  const row = (title: string) =>
    sql(
      `select status || '|' || coalesce(recurrence, '') || '|' ||
         to_char(starts_at at time zone 'Europe/London', 'HH24:MI') || '|' ||
         coalesce(location_note, '') || '|' ||
         coalesce(to_char(ends_at at time zone 'Europe/London', 'HH24:MI'), '')
       from public.events where title = '${title}' and status <> 'removed'`,
    );

  // Night 1: both go live, the aarti as one weekly event from its next date.
  let summary = await run(calendar());
  expect(summary).toMatchObject({ found: 2, published: 2, cancelled: 0 });
  expect(row("E2E Sync Sandhya Aarti")).toMatch(
    /^published\|RRULE:FREQ=WEEKLY.*\|19:00\|\|$/,
  );
  expect(row("E2E Sync Diwali Programme")).toBe(
    "published||18:00|Main hall|21:00",
  );
  const aartiId = sql(
    `select id from public.events where title = 'E2E Sync Sandhya Aarti'`,
  );
  const aartiDates = Number(
    sql(
      `select count(*) from public.event_occurrences where event_id = '${aartiId}'`,
    ),
  );
  expect(aartiDates).toBeGreaterThan(40);

  // Night 2: the aarti moves to 7.30pm (the same event, changed); Diwali
  // is gone from the website, once: kept for now.
  summary = await run(calendar({ aartiTime: "193000", diwali: false }));
  expect(summary).toMatchObject({ updated: 1, cancelled: 0, published: 0 });
  expect(
    sql(`select id from public.events where title = 'E2E Sync Sandhya Aarti'`),
  ).toBe(aartiId);
  expect(row("E2E Sync Sandhya Aarti")).toContain("|19:30|");
  expect(row("E2E Sync Diwali Programme")).toMatch(/^published/);

  // A night the website is down: nothing is cancelled.
  summary = await run(null);
  expect(summary).toMatchObject({ suspicious: true, cancelled: 0 });
  expect(row("E2E Sync Diwali Programme")).toMatch(/^published/);

  // Night 3: still gone, so it's cancelled.
  summary = await run(calendar({ aartiTime: "193000", diwali: false }));
  expect(summary).toMatchObject({ cancelled: 1 });
  expect(row("E2E Sync Diwali Programme")).toMatch(/^cancelled/);

  // Night 4: it's back on the website, so it's back on Toran.
  summary = await run(calendar({ aartiTime: "193000" }));
  expect(row("E2E Sync Diwali Programme")).toMatch(/^published/);

  // The committee changes the aarti's name on Toran: the website's next
  // change doesn't undo theirs.
  await new Promise((r) => setTimeout(r, 2500));
  sql(
    `update public.events set title = 'E2E Sync Sandhya Aarti (committee)' where id = '${aartiId}'`,
  );
  summary = await run(calendar({ aartiTime: "200000" }));
  expect(row("E2E Sync Sandhya Aarti (committee)")).toContain("|19:30|");

  sql(`delete from public.events where title like 'E2E Sync%'`);
  sql(`delete from public.website_connections where mandir_id = '${id}'`);
});

// A website listing a weekly event date by date, each its own listing.
function datedListings(days: number[]): string {
  return [
    "BEGIN:VCALENDAR",
    ...days.flatMap((d) => [
      "BEGIN:VEVENT",
      `UID:feast-${d}@e2e`,
      "SUMMARY:E2E Sync Love Feast",
      `DTSTART;TZID=Europe/London:${ymd(inDays(d))}T113000`,
      "LOCATION:Main hall",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ].join("\r\n");
}

test("an event listed week by week becomes one repeating event", async () => {
  test.setTimeout(60_000);
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  sql(`update public.mandirs set status = 'claimed' where slug = '${SLUG}'`);
  sql(`delete from public.events where title like 'E2E Sync%'`);
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  sql(`delete from public.event_claims where mandir_id = '${id}'`);
  sql(`delete from public.website_changes where mandir_id = '${id}'`);
  sql(`delete from public.website_connections where mandir_id = '${id}'`);
  sql(
    `insert into public.website_connections (mandir_id, website, auto_publish, auto_publish_chosen)
       values ('${id}', '${WEBSITE}', true, true)`,
  );
  const mandir = {
    id,
    slug: SLUG,
    name: "Gujarat Hindu Society",
    town: "Preston",
  };
  const run = (ics: string, autoPublish = true) =>
    syncWebsite(
      db!,
      mandir,
      {
        mandir_id: id,
        website: WEBSITE,
        auto_publish: autoPublish,
        read_posters: false,
      },
      { check: async () => night(ics) },
    );
  const live = () =>
    sql(
      `select count(*) || '|' || coalesce(max(recurrence), '') from public.events
         where title = 'E2E Sync Love Feast' and status = 'published'`,
    );

  // Two weeks listed: two events, as it might be a coincidence.
  await run(datedListings([3, 10]));
  expect(live()).toBe("2|");

  // A third week: one weekly event, the two before folded into it.
  await run(datedListings([3, 10, 17]));
  expect(live()).toMatch(/^1\|RRULE:FREQ=WEEKLY/);
  const feast = sql(
    `select id from public.events where title = 'E2E Sync Love Feast' and status = 'published'`,
  );
  expect(
    sql(
      `select count(*) from public.event_occurrences where event_id = '${feast}' and not cancelled`,
    ),
  ).toBe("3");

  // A fourth week on the website: the same event, a week longer.
  await run(datedListings([3, 10, 17, 24]));
  expect(live()).toMatch(/^1\|/);
  expect(
    sql(
      `select count(*) from public.event_occurrences where event_id = '${feast}' and not cancelled`,
    ),
  ).toBe("4");

  // Each change Toran made to follow the website is noted, to tell how
  // soon changes reach it (decision 0034).
  expect(
    sql(
      `select string_agg(distinct kind, ',' order by kind) from public.website_changes
         where mandir_id = '${id}'`,
    ),
  ).toBe("added,changed");

  // Checked first: it waits as one weekly event, with where it's held.
  sql(`delete from public.events where title like 'E2E Sync%'`);
  sql(`delete from public.website_events where mandir_id = '${id}'`);
  await run(datedListings([3, 10, 17]), false);
  expect(
    sql(
      `select proposed->>'repeat' || '|' || (proposed->>'location_note') from public.event_claims
         where mandir_id = '${id}' and proposed->>'title' = 'E2E Sync Love Feast' and status = 'pending'`,
    ),
  ).toBe("weekly|Main hall");

  sql(`delete from public.event_claims where mandir_id = '${id}'`);
  sql(`delete from public.events where title like 'E2E Sync%'`);
  sql(`delete from public.website_changes where mandir_id = '${id}'`);
  sql(`delete from public.website_connections where mandir_id = '${id}'`);
});
