import { expect, test } from "@playwright/test";
import { lessonsFor } from "../../lib/ai-lessons";
import { autoPostPaused } from "../../lib/ai-trust";
import { londonDate } from "../../lib/london";
import type { ReadEvent } from "../../lib/poster-reader";
import { queueRead } from "../../lib/poster-queue";
import { createRobotClient } from "../../lib/supabase/robot";
import { logIn, sql } from "./helpers";

// What Toran's AI reads goes on a mandir's page straight away when Toran's
// own checks pass, and waits otherwise; committees' corrections teach it;
// and a mandir goes back to checking first after mistakes (decision 0038).
// The AI is left out (tests can't reach it): these start from what it
// read. Each uses a mandir no other test looks at.

// A day this many days ahead that's a Sunday, and its weekday.
function sundayAfter(days: number): string {
  const at = new Date(Date.now() + days * 86_400_000);
  while (at.getUTCDay() !== 0) at.setUTCDate(at.getUTCDate() + 1);
  return londonDate(new Date(at.toISOString().slice(0, 10) + "T12:00:00Z"));
}

const read = (title: string, over: Partial<ReadEvent> = {}): ReadEvent => ({
  title,
  date: sundayAfter(10),
  time: "18:00",
  summary: "",
  repeat: "none",
  until: "",
  kind: "katha",
  ...over,
});

function clear(slug: string, like: string) {
  const id = sql(`select id from public.mandirs where slug = '${slug}'`);
  sql(`delete from public.event_claims where mandir_id = '${id}';
    delete from public.events where mandir_id = '${id}' and title like '${like}%'`);
  return id;
}

test("AI reads go live when Toran's checks pass, and the rest wait saying why", async () => {
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  const id = clear("iskcon-belfast", "E2E Auto");

  const result = await queueRead(
    db!,
    id,
    "email",
    [
      read("E2E Auto Satsang", { notes: { weekday: "Sunday" } }),
      read("E2E Auto Garba night", { time: "07:30" }),
      read("E2E Auto Havan", {
        time: "11:00",
        notes: { weekday: "Tuesday" },
      }),
    ],
    "",
    { env: {} },
  );
  expect(result.posted.map((e) => e.title)).toEqual(["E2E Auto Satsang"]);
  expect(result.waiting.map((e) => e.title)).toEqual([
    "E2E Auto Garba night",
    "E2E Auto Havan",
  ]);
  // Live, and marked as posted by Toran, not confirmed by the mandir.
  expect(
    sql(
      `select status || '|' || origin || '|' || (confirmed_at is null)
         from public.events where title = 'E2E Auto Satsang'`,
    ),
  ).toBe("published|poster|true");
  expect(
    sql(
      `select status || '|' || (auto_published_at is not null)
         from public.event_claims where proposed->>'title' = 'E2E Auto Satsang'`,
    ),
  ).toBe("accepted|true");
  // The others wait, with why.
  expect(
    sql(
      `select string_agg(proposed->>'title' || ':' || array_to_string(wait_reasons, ','), ' ' order by proposed->>'title')
         from public.event_claims where mandir_id = '${id}' and status = 'pending'`,
    ),
  ).toBe("E2E Auto Garba night:evening E2E Auto Havan:weekday");

  // Switched off, everything waits.
  const off = await queueRead(
    db!,
    id,
    "email",
    [read("E2E Auto Bhajan", { date: sundayAfter(17) })],
    "",
    { env: { AI_AUTO_POST: "off" } },
  );
  expect(off.posted).toEqual([]);
  expect(off.waiting).toHaveLength(1);
  clear("iskcon-belfast", "E2E Auto");
});

test("Toran learns a committee's corrections, and checks first again after mistakes", async () => {
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  const id = clear("iskcon-swansea-govinda-s", "E2E Learn");

  // Three aartis read at 7am go live...
  for (const [n, days] of [
    [1, 10],
    [2, 17],
    [3, 24],
  ] as const) {
    const done = await queueRead(
      db!,
      id,
      "email",
      [
        read(`E2E Learn Aarti ${n}`, {
          date: sundayAfter(days),
          time: "07:00",
        }),
      ],
      "",
      { env: {} },
    );
    expect(done.posted).toHaveLength(1);
  }
  // ...and the committee changes each to 7pm (two of them noted as
  // corrections, as the database does when a person edits an event).
  sql(`update public.events
         set starts_at = starts_at + interval '12 hours'
       where mandir_id = '${id}' and title like 'E2E Learn Aarti %'`);
  sql(`insert into public.event_corrections (event_id, mandir_id, origin, changed)
         select id, mandir_id, 'poster', '{time}' from public.events
         where mandir_id = '${id}' and title in ('E2E Learn Aarti 1', 'E2E Learn Aarti 2')`);

  const lessons = await lessonsFor(db!, id);
  expect(lessons.rules).toEqual([
    { field: "time", from: "07:00", to: "19:00" },
  ]);
  expect(lessons.lines).toContain(
    '"E2E Learn Aarti 1": the start time was read as 07:00; the committee changed it to 19:00.',
  );

  // Two of the last few were wrong: this mandir's reads wait again.
  expect(await autoPostPaused(db!, id)).toBe(true);
  const next = await queueRead(
    db!,
    id,
    "email",
    [read("E2E Learn Bhajan", { date: sundayAfter(31), time: "07:00" })],
    "",
    { env: {} },
  );
  expect(next.posted).toEqual([]);
  // The committee's usual correction is made, and what was read is kept.
  expect(
    sql(
      `select (proposed->>'time') || '|' || (read->>'time') || '|' || (proposed->'fixed')::text
         from public.event_claims where proposed->>'title' = 'E2E Learn Bhajan'`,
    ),
  ).toBe('19:00|07:00|["time"]');

  // Five checked and published just as read: it posts by itself again.
  for (const n of [1, 2, 3, 4, 5]) {
    sql(`insert into public.event_claims (mandir_id, proposed)
           values ('${id}', '{"title":"E2E Learn Checked ${n}","date":"${sundayAfter(40)}","time":"19:00","summary":"","repeat":"none","until":"","from":"email","link":"","read":"machine"}')`);
  }
  sql(`update public.event_claims set status = 'accepted'
       where mandir_id = '${id}' and proposed->>'title' like 'E2E Learn Checked %'`);
  expect(await autoPostPaused(db!, id)).toBe(false);
  clear("iskcon-swansea-govinda-s", "E2E Learn");
});

test("a committee sees what Toran posted, and takes one down", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  const slug = "hwa-radha-krishna-community-centre-romford";
  const id = clear(slug, "E2E Hub");
  const email = `posted-${Date.now()}@example.com`;
  await logIn(page, email);
  sql(`insert into public.mandir_admins (mandir_id, user_id)
         select '${id}', u.id from auth.users u where u.email = '${email}'`);
  sql(`update public.mandirs set status = 'claimed' where id = '${id}'`);

  await queueRead(
    db!,
    id,
    "email",
    [
      read("E2E Hub Satsang"),
      read("E2E Hub Kirtan", { date: sundayAfter(17) }),
      read("E2E Hub Raas", { time: "06:00" }),
    ],
    "",
    { env: {} },
  );

  await page.goto(`/manage/${slug}`);
  const card = page.getByRole("region", { name: /^What Toran did for you/ });
  await expect(card).toBeVisible();
  await expect(
    card.getByText("E2E Hub Satsang", { exact: true }),
  ).toBeVisible();
  await expect(
    card.getByRole("link", { name: /^Fix\W+E2E Hub Satsang$/ }),
  ).toHaveAttribute("href", new RegExp(`/manage/${slug}/events/`));
  // The one that waits says why.
  await expect(
    page.getByText(
      "Waiting for you because it sounds like an evening event but was read as morning.",
    ),
  ).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await card
    .getByRole("button", { name: /^Take down\W+E2E Hub Kirtan$/ })
    .click();
  await expect(card.getByText("E2E Hub Kirtan", { exact: true })).toHaveCount(
    0,
  );
  expect(
    sql(`select status from public.events where title = 'E2E Hub Kirtan'`),
  ).toBe("removed");
  // Noted as taken down, to learn from.
  expect(
    sql(
      `select outcome from public.event_corrections c
         join public.events e on e.id = c.event_id where e.title = 'E2E Hub Kirtan'`,
    ),
  ).toBe("removed");
  clear(slug, "E2E Hub");
  sql(`delete from public.mandir_admins where mandir_id = '${id}'`);
  sql(`update public.mandirs set status = 'listed' where id = '${id}'`);
});

test("an event held every day goes live as one, and a guessed year waits", async () => {
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  const slug =
    "huddersfield-hindu-temple-hindu-society-of-kirklees-and-calderdale";
  const id = clear(slug, "E2E Range");
  const first = sundayAfter(10);
  const last = new Date(Date.parse(`${first}T12:00:00Z`) + 8 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const result = await queueRead(
    db!,
    id,
    "email",
    [
      // Nine evenings of katha, read as one (lib/poster-reader.ts).
      read("E2E Range Bhagwat saptah", {
        time: "18:00",
        repeat: "daily",
        until: last,
        notes: { weekday: "Sunday" },
      }),
      // No year on the poster, and most of a year away.
      read("E2E Range Bhajan", {
        date: sundayAfter(330),
        time: "19:00",
        notes: { yearWritten: false },
      }),
    ],
    "",
    { env: {} },
  );
  expect(result.posted.map((e) => e.title)).toEqual([
    "E2E Range Bhagwat saptah",
  ]);
  // One event, on each of its nine days.
  expect(
    sql(
      `select count(*) from public.events e
         join public.event_occurrences o on o.event_id = e.id
         where e.title = 'E2E Range Bhagwat saptah' and e.status = 'published'`,
    ),
  ).toBe("9");
  expect(
    sql(
      `select array_to_string(wait_reasons, ',') from public.event_claims
         where mandir_id = '${id}' and proposed->>'title' = 'E2E Range Bhajan'`,
    ),
  ).toBe("year");
  clear(slug, "E2E Range");
});
