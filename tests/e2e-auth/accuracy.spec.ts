import { expect, test } from "@playwright/test";
import { logInAsAdmin, sql } from "./helpers";

// Toran admins see how accurate Toran's reading is (decision 0034): of
// the events it read for a mandir, which went live as read, which a person
// corrected, and which were turned down. Uses a mandir no other test looks
// at.
const SLUG = "hindu-cultural-society-middlesbrough";

test("admins see how often what Toran read went live as read", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  sql(`delete from public.event_claims where mandir_id = '${id}'`);
  sql(`delete from public.events where mandir_id = '${id}'`);
  const poster = (title: string, time: string) =>
    `'{"title":"${title}","date":"2027-01-09","time":"${time}","summary":"","repeat":"none","until":"","from":"whatsapp","link":""}'`;
  const event = (title: string, origin: string) =>
    sql(
      `insert into public.events (mandir_id, title, starts_at, status, origin)
         values ('${id}', '${title}', now() + interval '20 days', 'published', '${origin}')
         returning id`,
    );

  // A poster that went live just as Toran read it.
  const asRead = event("E2E Accuracy Bhajan", "poster");
  sql(
    `insert into public.event_claims (mandir_id, proposed, status, event_id)
       values ('${id}', ${poster("E2E Accuracy Bhajan", "19:00")}, 'pending', '${asRead}')`,
  );
  // One whose time a person put right before publishing it.
  const fixed = event("E2E Accuracy Garba", "poster");
  sql(
    `insert into public.event_claims (mandir_id, proposed, event_id)
       values ('${id}', ${poster("E2E Accuracy Garba", "19:30")}, '${fixed}')`,
  );
  sql(
    `update public.event_claims set proposed = proposed || '{"time":"20:00"}'
       where event_id = '${fixed}'`,
  );
  sql(
    `update public.event_claims set status = 'accepted' where mandir_id = '${id}'`,
  );
  // One Toran put live from the website that the committee took down.
  const removed = event("E2E Accuracy Satsang", "website");
  sql(
    `insert into public.event_corrections (event_id, mandir_id, origin, outcome)
       values ('${removed}', '${id}', 'website', 'removed')`,
  );

  await logInAsAdmin(page, `accuracy-${Date.now()}@example.com`);
  await page.goto("/ops");
  await page.getByRole("link", { name: "Accuracy" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Accuracy", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Right first time").first()).toBeVisible();

  // Read, right first time, as read, corrected, turned down, waiting.
  const row = page
    .getByRole("row")
    .filter({ hasText: "Hindu Cultural Society" });
  await expect(row.getByRole("cell")).toHaveText([
    /Hindu Cultural Society/,
    "3",
    "33%",
    "1",
    "1",
    "1",
    "0",
  ]);
  await expect(
    page.getByRole("row").filter({ hasText: /^Time/ }).getByRole("cell").nth(1),
  ).not.toHaveText("0");

  sql(`delete from public.event_claims where mandir_id = '${id}'`);
  sql(`delete from public.events where mandir_id = '${id}'`);
});
