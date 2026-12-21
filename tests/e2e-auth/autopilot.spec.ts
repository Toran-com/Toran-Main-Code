import { expect, test } from "@playwright/test";
import { loadStanding } from "../../lib/autopilot-data";
import { runAutopilot } from "../../lib/autopilot-run";
import { createRobotClient } from "../../lib/supabase/robot";
import { logInAsAdmin, sql } from "./helpers";

// The autopilot control room (decision 0041): a job that ran and did
// nothing, and a website failing for days, are shown on /ops/autopilot
// and in the morning report emailed to Toran's admins; a job can be run
// again from the page, but not twice in a row. Uses a mandir no other test
// looks at, and only the jobs no other test reads.

const SLUG = "shivalaya-leicestershire-brahma-samaj";

function clear(id: string) {
  sql(`delete from public.job_runs where job in ('times', 'websites', 'autopilot');
    delete from public.sources where mandir_id = '${id}' and kind = 'crawler'`);
}

test("the autopilot says what needs an admin each morning, and runs a job again", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  clear(id);

  // Last night: the daily times job looked at no mandirs, and this
  // mandir's website has been unreachable for ten days.
  sql(`insert into public.job_runs (job, summary) values
      ('times', '{"sites": 0, "filled": 0, "updated": 0, "failed": 0}'),
      ('websites', '{"sites": 0}');
    insert into public.sources (mandir_id, kind, label, url, last_outcome)
      values ('${id}', 'crawler', 'Website check', 'https://shivalaya-e2e.example/', 'unreachable');
    update public.sources set failing_since = now() - interval '10 days'
      where mandir_id = '${id}' and kind = 'crawler'`);
  const mandir = sql(
    `select name || ', ' || town from public.mandirs where id = '${id}'`,
  );

  // The nightly look emails the admins, once.
  const sent: { to: string; subject: string; text: string }[] = [];
  const send = (async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    sent.push({ to: body.to, subject: body.subject, text: body.text });
    return new Response(JSON.stringify({ id: "e2e" }), { status: 200 });
  }) as typeof fetch;
  const env = {
    ADMIN_ALERTS_TO: "alerts@toran-e2e.example",
    RESEND_API_KEY: "test-only",
    DIGEST_FROM: "Toran <hello@toran-e2e.example>",
  };
  const first = await runAutopilot(db!, {
    env,
    send,
    site: "https://toran.example",
  });
  expect(first.emailed).toBe(true);
  expect(first.keys).toContain("times:none");
  expect(first.keys).toContain(`source:website:${id}`);
  expect(sent).toHaveLength(1);
  expect(sent[0].subject).toMatch(
    /^Toran: \d+ events? went live, \d+ of \d+ mandirs have events, \d+ things need you$/,
  );
  expect(sent[0].text).toContain("Read 0 mandir websites.");
  expect(sent[0].text).toContain("Daily times: Looked at no mandirs");
  expect(sent[0].text).toContain(
    `${mandir}: its website hasn't been readable for 10 days`,
  );
  // The report goes every morning, so a quiet night is seen as quiet.
  const second = await runAutopilot(db!, {
    env,
    send,
    site: "https://toran.example",
  });
  expect(second.emailed).toBe(true);
  expect(sent).toHaveLength(2);

  // The admin sees it all on the page.
  await logInAsAdmin(page, `autopilot-${Date.now()}@example.com`);
  await page.goto("/ops/autopilot");
  const needs = page.getByRole("region", { name: "Needs you" });
  await expect(
    needs.getByText("Daily times: Looked at no mandirs"),
  ).toBeVisible();
  const times = page.getByRole("listitem").filter({
    has: page.getByRole("heading", { name: "Daily times" }),
  });
  await expect(times).toContainText("Needs a look");
  await expect(times).toContainText("Looked at 0 mandirs' websites");
  const failing = page.getByRole("region", {
    name: "Websites and calendars Toran can't read",
  });
  await expect(
    failing.getByRole("listitem").filter({ hasText: mandir }),
  ).toContainText("For 10 days");

  // It just ran, so it isn't started again.
  await times.getByRole("button", { name: "Run daily times now" }).click();
  await expect(
    page.getByText("That job ran in the last few minutes"),
  ).toBeVisible();

  // Once it hasn't run lately, it can be.
  sql(`delete from public.job_runs where job = 'times'`);
  await page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: "Daily times" }) })
    .getByRole("button", { name: "Run daily times now" })
    .click();
  await expect(
    page.getByText("The daily times have been looked at."),
  ).toBeVisible();

  clear(id);
});

test("where Toran stands is read from the events and the queue themselves", async () => {
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  const clear = () =>
    sql(`delete from public.events where mandir_id = '${id}' and title like 'E2E Stands%';
      delete from public.event_claims where mandir_id = '${id}' and proposed ->> 'title' like 'E2E Stands%'`);
  clear();
  const before = await loadStanding(db!);
  // A one-off and a weekly event coming up, one that's been, and one
  // taken down: two more upcoming, one found by Toran in the last day.
  sql(`insert into public.events (mandir_id, title, starts_at, status, origin)
    values ('${id}', 'E2E Stands Bhajan', now() + interval '3 days', 'published', 'website'),
           ('${id}', 'E2E Stands Gone', now() - interval '3 days', 'published', 'mandir'),
           ('${id}', 'E2E Stands Removed', now() + interval '4 days', 'removed', 'website')`);
  const weekly =
    sql(`insert into public.events (mandir_id, title, starts_at, status, origin, recurrence)
    values ('${id}', 'E2E Stands Weekly', now() - interval '6 days', 'published', 'mandir', 'RRULE:FREQ=WEEKLY')
    returning id`);
  sql(`insert into public.event_occurrences (event_id, starts_at)
    values ('${weekly}', now() - interval '6 days'), ('${weekly}', now() + interval '1 day')`);
  // A festival's name with only a date is counted apart.
  sql(`insert into public.events (mandir_id, title, starts_at, status, origin, all_day)
    values ('${id}', 'E2E Stands Holi', now() + interval '5 days', 'published', 'mandir', true)`);
  // Two waiting: one from a website's data, one the AI read.
  sql(`insert into public.event_claims (mandir_id, proposed)
    values ('${id}', '{"title": "E2E Stands Site", "from": "website"}'),
           ('${id}', '{"title": "E2E Stands AI", "from": "website", "read": "machine"}')`);

  const after = await loadStanding(db!);
  expect(after.events - before.events).toBe(2);
  expect(after.found - before.found).toBe(1);
  expect(after.dateOnly - before.dateOnly).toBe(1);
  expect(after.byPeople - before.byPeople).toBe(3);
  expect(after.waiting.website - before.waiting.website).toBe(1);
  expect(after.waiting.ai - before.waiting.ai).toBe(1);
  expect(after.mandirs).toBe(before.mandirs);
  expect(after.withEvents).toBeGreaterThanOrEqual(before.withEvents);
  expect(after.withEvents).toBeLessThanOrEqual(after.mandirs);
  clear();
});
