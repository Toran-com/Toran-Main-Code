import { expect, test } from "@playwright/test";
import { londonDate } from "../../lib/london";
import { createRobotClient } from "../../lib/supabase/robot";
import { adoptWebsites } from "../../lib/website-adopt";
import type { CheckResult } from "../../lib/website-check";
import { syncWebsite } from "../../lib/website-connect";
import { eventsFromIcs } from "../../lib/website-events";
import { inputFrom } from "../../lib/website-sync";
import { publishWaitingWebsiteEvents } from "../../lib/website-queue";
import { sql } from "./helpers";

// Toran reads every listed mandir's website (decision 0042): one with no
// committee yet has its website linked by Toran, is read by the nightly
// website job (as is a mandir with a committee, until it says stop:
// decision 0045), and what it puts on says "From the mandir's website" (not
// confirmed by the mandir, so it shows as "From the mandir's website",
// lib/event-kinds.ts sourceLabel). The link follows the mandir's address, and
// goes with it; a committee can stop it. The
// website's calendar is made up here (tests can't reach real websites).
// Uses mandirs no other test looks at.

const SLUG = "shri-krishan-mandir-wolverhampton";
const CLAIMED = "shri-sithi-vinayagar-thevasthanam-harrow";
const WEBSITE = "https://krishan-e2e.example/";

const ymd = (days: number) =>
  londonDate(new Date(Date.now() + days * 86_400_000)).replaceAll("-", "");

const calendar: CheckResult = {
  outcome: "found",
  events: eventsFromIcs(
    [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:geeta@krishan-e2e",
      "SUMMARY:E2E Linked Geeta Path",
      `DTSTART;TZID=Europe/London:${ymd(9)}T180000`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n"),
    `${WEBSITE}feed.ics`,
  ),
  documents: [],
  pagesRead: 1,
  texts: [],
  notes: [],
};

test("Toran links and reads the website of a mandir with no committee", async () => {
  test.setTimeout(90_000);
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  const claimed = sql(
    `select id from public.mandirs where slug = '${CLAIMED}'`,
  );
  const clear = () =>
    sql(`delete from public.events where mandir_id = '${id}' and title like 'E2E Linked%';
      delete from public.website_connections where linked_by_toran or mandir_id in ('${id}', '${claimed}');
      delete from public.website_declines where mandir_id in ('${id}', '${claimed}');
      update public.mandirs set status = 'listed' where id in ('${id}', '${claimed}')`);
  clear();
  sql(`update public.mandirs set website = '${WEBSITE}' where id = '${id}';
    update public.mandirs set status = 'claimed', website = 'https://vinayagar-e2e.example/'
      where id = '${claimed}'`);

  // Linked by Toran, the claimed one too (decision 0045)...
  await adoptWebsites(db!);
  expect(
    sql(`select website || '|' || linked_by_toran || '|' || auto_publish || '|' || read_posters
           from public.website_connections where mandir_id = '${id}'`),
  ).toBe(`${WEBSITE}|true|true|true`);
  expect(
    sql(
      `select linked_by_toran from public.website_connections where mandir_id = '${claimed}'`,
    ),
  ).toBe("t");
  // ...but once its committee stops Toran reading it, it isn't linked again
  // (app/(mandir)/manage/[slug]/actions.ts disconnectWebsite).
  sql(`delete from public.website_connections where mandir_id = '${claimed}';
    insert into public.website_declines (mandir_id) values ('${claimed}')`);
  await adoptWebsites(db!);
  expect(
    sql(
      `select count(*) from public.website_connections where mandir_id = '${claimed}'`,
    ),
  ).toBe("0");
  // And it's among the websites the nightly job reads.
  const { data: due } = await db!.rpc("website_connections_due", {
    max_sites: 1000,
  });
  expect(
    (due as { slug: string; linked_by_toran: boolean }[]).find(
      (d) => d.slug === SLUG,
    ),
  ).toMatchObject({ linked_by_toran: true });

  // Read: its event goes on, not as confirmed by the mandir.
  await syncWebsite(
    db!,
    { id, slug: SLUG, name: "Shri Krishan Mandir", town: "Wolverhampton" },
    {
      mandir_id: id,
      website: WEBSITE,
      auto_publish: true,
      read_posters: true,
      linked_by_toran: true,
    },
    { check: async () => calendar },
  );
  expect(
    sql(`select status || '|' || origin || '|' || (confirmed_at is null)
           from public.events where mandir_id = '${id}' and title = 'E2E Linked Geeta Path'`),
  ).toBe("published|website|true");
  // The link follows a new address, and goes when there's none.
  sql(
    `update public.mandirs set website = 'https://krishan-new-e2e.example/' where id = '${id}'`,
  );
  await adoptWebsites(db!);
  expect(
    sql(
      `select website from public.website_connections where mandir_id = '${id}'`,
    ),
  ).toBe("https://krishan-new-e2e.example/");
  sql(`update public.mandirs set website = null where id = '${id}'`);
  await adoptWebsites(db!);
  expect(
    sql(
      `select count(*) from public.website_connections where mandir_id = '${id}'`,
    ),
  ).toBe("0");

  clear();
});

test("an event an earlier website check left waiting is put on, not left for a person", async () => {
  test.setTimeout(90_000);
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  const clear = () =>
    sql(`delete from public.events where mandir_id = '${id}' and title like 'E2E Linked%';
      delete from public.event_claims where mandir_id = '${id}' and proposed ->> 'title' like 'E2E Linked%';
      delete from public.autopilot_actions where mandir_id = '${id}' and title like 'E2E Linked%';
      delete from public.website_events where mandir_id = '${id}';
      delete from public.website_connections where mandir_id = '${id}'`);
  clear();
  sql(
    `update public.mandirs set website = '${WEBSITE}', status = 'listed' where id = '${id}'`,
  );
  // The nightly website check queued it for a person, before Toran linked
  // the website (lib/website-claims.ts).
  const proposed = JSON.stringify({
    ...inputFrom(calendar.events[0]),
    from: "website",
    link: WEBSITE,
  }).replaceAll("'", "''");
  const claim =
    sql(`insert into public.event_claims (mandir_id, proposed, confidence)
    values ('${id}', '${proposed}'::jsonb, 0.8) returning id`);

  await adoptWebsites(db!);
  await syncWebsite(
    db!,
    { id, slug: SLUG, name: "Shri Krishan Mandir", town: "Wolverhampton" },
    {
      mandir_id: id,
      website: WEBSITE,
      auto_publish: true,
      read_posters: true,
      linked_by_toran: true,
    },
    { check: async () => calendar },
  );
  expect(
    sql(`select status || '|' || (auto_published_at is not null)
           from public.event_claims where id = '${claim}'`),
  ).toBe("accepted|true");
  expect(
    sql(`select count(*) || '|' || min(status)
           from public.events where mandir_id = '${id}' and title = 'E2E Linked Geeta Path'`),
  ).toBe("1|published");
  // Shown to the committee as something Toran did, and followed from now on.
  expect(
    sql(`select count(*) from public.autopilot_actions
           where mandir_id = '${id}' and kind = 'added' and title = 'E2E Linked Geeta Path'`),
  ).toBe("1");
  expect(
    sql(`select count(*) from public.website_events where mandir_id = '${id}'`),
  ).toBe("1");

  clear();
  sql(`update public.mandirs set website = null where id = '${id}'`);
});

test("upcoming website events waiting in the queue go on by themselves", async () => {
  test.setTimeout(90_000);
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  const clear = () =>
    sql(`delete from public.events where mandir_id = '${id}' and title like 'E2E Queue%';
      delete from public.event_claims where mandir_id = '${id}' and proposed ->> 'title' like 'E2E Queue%';
      delete from public.autopilot_actions where mandir_id = '${id}' and title like 'E2E Queue%';
      delete from public.website_connections where mandir_id = '${id}'`);
  clear();
  sql(`insert into public.website_connections (mandir_id, website, linked_by_toran, auto_publish)
    values ('${id}', '${WEBSITE}', true, true)`);
  const day = (days: number) =>
    londonDate(new Date(Date.now() + days * 86_400_000));
  const queue = (title: string, date: string, extra = "", reasons = "{}") =>
    sql(`insert into public.event_claims (mandir_id, proposed, confidence, wait_reasons)
      values ('${id}', jsonb_build_object('title', '${title}', 'date', '${date}', 'time', '18:00',
        'end_time', '', 'summary', '', 'repeat', 'none', 'until', '', 'kind', 'bhajan',
        'cost_note', '', 'tickets_url', '', 'location_note', '', 'from', 'website',
        'link', '${WEBSITE}'${extra}), 0.8, '${reasons}') returning id`);
  const upcoming = queue("E2E Queue Bhajan", day(6));
  const past = queue("E2E Queue Past", day(-3));
  const held = queue("E2E Queue Held", day(8), "", "{far}");
  // The AI's reads of the website: one held only as a look-alike, which is
  // what a post the database refused was marked until decision 0047, goes
  // on; one held for another reason waits.
  const read = queue(
    "E2E Queue Read",
    day(9),
    ", 'read', 'machine'",
    "{lookAlike}",
  );
  const doubtful = queue(
    "E2E Queue Festival",
    day(11),
    ", 'read', 'machine'",
    "{festival}",
  );

  const result = await publishWaitingWebsiteEvents(db!);
  expect(result.published).toBeGreaterThanOrEqual(1);
  expect(
    sql(`select status || '|' || (auto_published_at is not null)
           from public.event_claims where id = '${upcoming}'`),
  ).toBe("accepted|true");
  expect(
    sql(`select status || '|' || origin || '|' || (confirmed_at is null)
           from public.events where mandir_id = '${id}' and title = 'E2E Queue Bhajan'`),
  ).toBe("published|website|true");
  expect(
    sql(`select count(*) from public.autopilot_actions
           where mandir_id = '${id}' and kind = 'added' and title = 'E2E Queue Bhajan'`),
  ).toBe("1");
  expect(result.failed).toBe(0);
  expect(
    sql(`select status from public.event_claims where id = '${read}'`),
  ).toBe("accepted");
  expect(
    sql(`select count(*) from public.events
           where mandir_id = '${id}' and title = 'E2E Queue Read' and status = 'published'`),
  ).toBe("1");
  // The past one, the held one and the doubtful AI read wait as before.
  for (const left of [past, held, doubtful]) {
    expect(
      sql(`select status from public.event_claims where id = '${left}'`),
    ).toBe("pending");
  }
  // With "Put events straight away" off, nothing goes on.
  sql(
    `update public.website_connections set auto_publish = false where mandir_id = '${id}'`,
  );
  const later = queue("E2E Queue Later", day(10));
  await publishWaitingWebsiteEvents(db!);
  expect(
    sql(`select status from public.event_claims where id = '${later}'`),
  ).toBe("pending");

  clear();
});

test("a website's event the AI holds a copy of goes on as the website gives it", async () => {
  test.setTimeout(90_000);
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  const clear = () =>
    sql(`delete from public.events where mandir_id = '${id}' and title like 'E2E Linked%';
      delete from public.event_claims where mandir_id = '${id}' and proposed ->> 'title' like 'E2E Linked%';
      delete from public.autopilot_actions where mandir_id = '${id}' and title like 'E2E Linked%';
      delete from public.website_events where mandir_id = '${id}';
      delete from public.website_connections where mandir_id = '${id}'`);
  clear();
  // Toran's AI read the same event off the website's pages, a little
  // differently, and held it (decision 0038): until decision 0047 the
  // website's own listing of it was then skipped, and neither went on.
  const read = JSON.stringify({
    ...inputFrom(calendar.events[0]),
    summary: "As the AI read it",
    from: "website",
    link: WEBSITE,
    read: "machine",
  }).replaceAll("'", "''");
  const claim =
    sql(`insert into public.event_claims (mandir_id, proposed, confidence, wait_reasons)
    values ('${id}', '${read}'::jsonb, 0.4, '{weekday}') returning id`);

  const synced = await syncWebsite(
    db!,
    { id, slug: SLUG, name: "Shri Krishan Mandir", town: "Wolverhampton" },
    {
      mandir_id: id,
      website: WEBSITE,
      auto_publish: true,
      read_posters: false,
      linked_by_toran: true,
    },
    { check: async () => calendar },
  );
  expect(synced.published).toBe(1);
  expect(synced.failedWrites).toBe(0);
  // On as the website gives it, followed from now on,
  expect(
    sql(`select count(*) || '|' || min(status) || '|' || min(coalesce(summary, ''))
           from public.events where mandir_id = '${id}' and title = 'E2E Linked Geeta Path'`),
  ).toBe("1|published|");
  expect(
    sql(`select count(*) from public.website_events where mandir_id = '${id}'`),
  ).toBe("1");
  // and the AI's copy is closed as that event, confirmed by the website.
  expect(
    sql(`select c.status || '|' || c.confirmed_by || '|' || (c.event_id = e.id)
           from public.event_claims c, public.events e
           where c.id = '${claim}' and e.mandir_id = '${id}' and e.title = 'E2E Linked Geeta Path'`),
  ).toBe("accepted|website|true");

  clear();
});
