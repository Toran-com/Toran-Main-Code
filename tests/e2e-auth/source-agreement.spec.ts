import { expect, test } from "@playwright/test";
import { londonDate } from "../../lib/london";
import { confirmFromWebsite, queueRead } from "../../lib/poster-queue";
import type { ReadEvent } from "../../lib/poster-reader";
import { createRobotClient } from "../../lib/supabase/robot";
import { logInAsAdmin, sql } from "./helpers";

// One event told by two sources (decision 0039): when a poster and a
// mandir's website give the same name, date and time, the copy waiting is
// posted; when they give it on nearby days, the AI read waits, and the
// reviewer sees both versions. Starts from what the AI read (tests can't
// reach it). Uses a mandir no other test looks at.

const SLUG = "hindu-temple-cultural-and-community-centre-nottingham";

function sundayAfter(days: number): string {
  const at = new Date(Date.now() + days * 86_400_000);
  while (at.getUTCDay() !== 0) at.setUTCDate(at.getUTCDate() + 1);
  return londonDate(new Date(at.toISOString().slice(0, 10) + "T12:00:00Z"));
}

const shift = (date: string, days: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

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

function clear() {
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  sql(`delete from public.event_claims where mandir_id = '${id}';
    delete from public.events where mandir_id = '${id}' and title like 'E2E Agree%'`);
  return id;
}

// A copy waiting in the review queue, as a website check or an AI read
// leaves it.
function waiting(
  id: string,
  title: string,
  date: string,
  time: string,
  from: string,
  reasons = "{}",
) {
  const machine = from === "website" ? "" : `,"read":"machine"`;
  sql(`insert into public.event_claims (mandir_id, proposed, wait_reasons) values ('${id}',
    '{"title":"${title}","date":"${date}","time":"${time}","summary":"","repeat":"none","until":"","from":"${from}","link":""${machine}}',
    '${reasons}')`);
}

test("two sources giving the same event post the copy that waits", async () => {
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  const id = clear();
  const day = sundayAfter(10);

  // The website's copy waits for the committee; then a poster by email
  // gives just the same, though its weekday was read wrong.
  waiting(id, "E2E Agree Annakut", day, "11:00", "website");
  const result = await queueRead(
    db!,
    id,
    "email",
    [
      read("E2E Agree Annakoot", {
        time: "11:00",
        notes: { weekday: "Tuesday" },
      }),
    ],
    "",
    { env: {} },
  );
  expect(result.confirmed.map((e) => e.title)).toEqual(["E2E Agree Annakoot"]);
  expect(result.posted).toHaveLength(1);
  expect(result.added).toBe(0);
  // The website's copy is live, posted by Toran, confirmed by the email.
  expect(
    sql(
      `select c.status || '|' || c.confirmed_by || '|' || (c.auto_published_at is not null) || '|' || e.status || '|' || e.origin
         from public.event_claims c join public.events e on e.id = c.event_id
         where c.mandir_id = '${id}' and c.proposed->>'title' = 'E2E Agree Annakut'`,
    ),
  ).toBe("accepted|email|true|published|website");

  // The other way round: an AI read waits (its weekday didn't match), and
  // the website then lists it at the same time.
  const later = sundayAfter(17);
  waiting(id, "E2E Agree Havan", later, "10:00", "email", "{weekday}");
  // Something waiting for a reason a second source doesn't settle stays.
  waiting(id, "E2E Agree Bhajan", later, "19:00", "whatsapp", "{notice}");
  expect(
    await confirmFromWebsite(
      db!,
      id,
      [
        { title: "E2E Agree Havan", date: later, time: "10:00" },
        { title: "E2E Agree Bhajan", date: later, time: "19:00" },
      ],
      { env: {} },
    ),
  ).toBe(1);
  expect(
    sql(
      `select string_agg(proposed->>'title' || ':' || status || ':' || coalesce(confirmed_by, '-'), ' ' order by proposed->>'title')
         from public.event_claims where mandir_id = '${id}' and proposed->>'title' in ('E2E Agree Havan', 'E2E Agree Bhajan')`,
    ),
  ).toBe("E2E Agree Bhajan:pending:- E2E Agree Havan:accepted:website");

  // Switched off, nothing is posted.
  waiting(id, "E2E Agree Puja", later, "12:00", "website");
  const off = await queueRead(
    db!,
    id,
    "email",
    [read("E2E Agree Puja", { date: later, time: "12:00" })],
    "",
    { env: { AI_AUTO_POST: "off" } },
  );
  expect(off.confirmed).toEqual([]);
  expect(off.skipped).toBe(1);
  clear();
});

test("an AI read that gives an event on another day waits, beside the other version", async ({
  page,
}) => {
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  const id = clear();
  const day = sundayAfter(24);

  waiting(id, "E2E Agree Bhagwat katha", day, "18:00", "website");
  const result = await queueRead(
    db!,
    id,
    "email",
    [
      read("E2E Agree Bhagwat katha", {
        date: shift(day, -1),
        notes: { weekday: "Saturday" },
      }),
    ],
    "",
    { env: {} },
  );
  expect(result.posted).toEqual([]);
  expect(result.waiting).toHaveLength(1);
  expect(
    sql(
      `select array_to_string(wait_reasons, ',') from public.event_claims
         where mandir_id = '${id}' and proposed->>'from' = 'email'`,
    ),
  ).toBe("disagree");

  // Toran's admin sees both versions side by side.
  await logInAsAdmin(page, `agree-${Date.now()}@example.com`);
  await page.goto("/ops/posters");
  const item = page
    .getByRole("listitem")
    .filter({ hasText: "another version of it gives a different date" });
  await expect(item).toBeVisible();
  await expect(
    item.getByText("Another version gives a different date"),
  ).toBeVisible();
  await expect(item.getByText("Also waiting: Mandir's website")).toBeVisible();
  // Not one to publish with others at a tick.
  await expect(item.getByLabel("Tick to publish with the others")).toHaveCount(
    0,
  );
  clear();
});
