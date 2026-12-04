import { expect, test } from "@playwright/test";
import { checkDailyTimes, runDailyTimes } from "../../lib/daily-times-run";
import type { readDailyTimes } from "../../lib/daily-times";
import { createRobotClient } from "../../lib/supabase/robot";
import { logIn, mandirSetting, sql } from "./helpers";

// A mandir's daily times from its own website (decision 0040): what passes
// Toran's checks goes on its page by itself, its aartis into What's on;
// the committee is told, and once they change the times they're theirs.
// A mandir whose times a person gave isn't looked at. Starts from what
// the AI read (tests can't reach it). Uses mandirs no other test looks at.

const SLUG = "baps-shri-swaminarayan-mandir-leicester";
const OTHER = "international-siddhashram-shakti-centre-harrow";
const SITE = "https://times-e2e.example/";
const OTHER_SITE = "https://times-e2e-other.example/";

const WORDS =
  "Temple timings: open daily 7:30am – 12:00pm and 4pm – 8pm. Mangla aarti 7:30am. Sandhya aarti 7pm daily.";

const pages = async (website: string) =>
  website === SITE ? [{ url: `${SITE}timings`, words: WORDS }] : null;

// The AI's answer, with one time that isn't on the page.
const read: typeof readDailyTimes = async () => ({
  ok: true,
  times: {
    forThisMandir: true,
    opening: [
      { days: [1, 2, 3, 4, 5, 6, 7], opens: "07:30", closes: "12:00" },
      { days: [1, 2, 3, 4, 5, 6, 7], opens: "16:00", closes: "20:00" },
    ],
    aartis: [
      { name: "Mangla aarti", days: [1, 2, 3, 4, 5, 6, 7], time: "07:30" },
      { name: "Sandhya aarti", days: [1, 2, 3, 4, 5, 6, 7], time: "19:00" },
      { name: "Shayan aarti", days: [1, 2, 3, 4, 5, 6, 7], time: "21:00" },
    ],
  },
  usage: { model: "claude-opus-5-5", input_tokens: 900, output_tokens: 200 },
});

const env = { ANTHROPIC_API_KEY: "test-only" };

// What the fake reads cost is counted like a real one; it's taken off
// again, so it doesn't change other tests' sums of the month's spending.
function reset() {
  sql(`delete from public.ai_spend where job = 'daily_times';
    update public.mandirs set website = case slug when '${SLUG}' then '${SITE}' else '${OTHER_SITE}' end,
      opening_hours = null, aarti_times = null, times_from = null, times_url = null,
      times_hash = null, times_checked_at = null, status = 'claimed'
    where slug in ('${SLUG}', '${OTHER}');
    update public.events set status = 'removed'
      where origin = 'aarti' and mandir_id in (select id from public.mandirs where slug in ('${SLUG}', '${OTHER}'))`);
}

test("a mandir's times come from its website, until the committee changes them", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  reset();
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);

  // No times kept as empty lists still counts as none.
  sql(`update public.mandirs set opening_hours = '[]', aarti_times = '[]'
    where slug = '${SLUG}'`);
  // A person gave the other mandir's times: Toran doesn't look at it.
  sql(`update public.mandirs set aarti_times = '[{"name": "Aarti", "time": "18:00"}]'
    where slug = '${OTHER}'`);
  const asked: string[] = [];
  const run = await runDailyTimes(db!, {
    max: 500,
    fetchPages: async (website) => {
      asked.push(website);
      return pages(website);
    },
    read,
    env,
  });
  expect(asked).toContain(SITE);
  expect(asked).not.toContain(OTHER_SITE);
  expect(run.changed).toContain(SLUG);

  // What was on the page went on; the time that wasn't didn't.
  expect(
    sql(`select times_from || '|' || times_url || '|' || jsonb_array_length(opening_hours)
           || '|' || (select string_agg(a->>'name' || ' ' || (a->>'time'), ', ') from jsonb_array_elements(aarti_times) a)
         from public.mandirs where slug = '${SLUG}'`),
  ).toBe(`website|${SITE}timings|14|Mangla aarti 07:30, Sandhya aarti 19:00`);
  // Its aartis are in What's on, every day.
  expect(
    sql(`select string_agg(title || ':' || recurrence, ', ' order by title) from public.events
           where mandir_id = '${id}' and origin = 'aarti' and status = 'published'`),
  ).toMatch(/^Mangla aarti:.*daily.*, Sandhya aarti:.*daily/i);
  // What it cost is counted.
  expect(
    Number(
      sql(`select count(*) from public.ai_spend where job = 'daily_times'`),
    ),
  ).toBeGreaterThan(0);
  sql(`delete from public.ai_spend where job = 'daily_times'`);

  // The same words again aren't read again.
  let reads = 0;
  const again = await checkDailyTimes(
    db!,
    {
      id,
      slug: SLUG,
      name: "Test",
      town: "Leicester",
      website: SITE,
      opening_hours: null,
      aarti_times: null,
      times_from: "website",
      times_hash: sql(
        `select times_hash from public.mandirs where slug = '${SLUG}'`,
      ),
    },
    { left: 1000 },
    {
      fetchPages: pages,
      read: async (...args) => {
        reads++;
        return read(...args);
      },
      env,
    },
  );
  expect(again).toBe("unchanged");
  expect(reads).toBe(0);

  // The committee is told where they came from.
  const email = `times-${Date.now()}@example.com`;
  await logIn(page, email);
  sql(`insert into public.mandir_admins (mandir_id, user_id, consented_at)
    select '${id}', id, now() from auth.users where email = '${email}'
    on conflict do nothing`);
  await page.goto(`/manage/${SLUG}`);
  const sheet = await mandirSetting(page, "Details");
  await expect(sheet.getByTestId("times-from-website")).toContainText(
    "Toran took your opening and aarti times from your website",
  );
  // Saving other details leaves them the website's.
  await sheet.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Saved. Your public page")).toBeVisible();
  expect(
    sql(`select times_from from public.mandirs where slug = '${SLUG}'`),
  ).toBe("website");
  // Families see them, and where they came from.
  await page.goto(`/mandirs/${SLUG}`);
  await expect(page.getByText("Mangla aarti")).toBeVisible();
  await expect(
    page.getByText("Taken from the mandir's own website."),
  ).toBeVisible();

  // The committee changes one: now they're the committee's.
  await page.goto(`/manage/${SLUG}`);
  const details = await mandirSetting(page, "Details");
  await details.locator('input[name="aarti-time-1"]').fill("18:45");
  await details.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Saved. Your public page")).toBeVisible();
  expect(
    sql(
      `select coalesce(times_from, 'theirs') from public.mandirs where slug = '${SLUG}'`,
    ),
  ).toBe("theirs");
  await page.goto(`/mandirs/${SLUG}`);
  await expect(
    page.getByText("Taken from the mandir's own website."),
  ).toHaveCount(0);

  reset();
  sql(`delete from public.mandir_admins where mandir_id = '${id}';
    update public.mandirs set status = 'listed' where slug in ('${SLUG}', '${OTHER}')`);
});
