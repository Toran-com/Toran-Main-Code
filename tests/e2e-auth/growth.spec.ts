import { expect, test } from "@playwright/test";
import { logInAsAdmin, sql } from "./helpers";

// "How Toran is doing" (decision 0043): the week's figures, and the mandir
// Toran already does most for first among those to approach. Other tests'
// figures are in the same database, so this checks what this test adds
// shows, not the totals. Uses a mandir no other test looks at.

const SLUG = "shree-swaminarayan-mandir-loyadham-south-harrow";

test("Toran's admins see how Toran is doing this week", async ({ page }) => {
  test.setTimeout(90_000);
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  const name = sql(`select name from public.mandirs where id = '${id}'`);
  const clear = () =>
    sql(`delete from public.events where mandir_id = '${id}' and title like 'E2E Growth%';
      delete from public.autopilot_actions where mandir_id = '${id}';
      update public.mandirs set status = 'listed' where id = '${id}'`);
  clear();
  // More events coming up than any other mandir with no committee.
  sql(`insert into public.events (mandir_id, title, starts_at, status, origin)
      select '${id}', 'E2E Growth ' || n, now() + (n || ' days')::interval, 'published', 'website'
      from generate_series(1, 60) n;
    insert into public.autopilot_actions (mandir_id, kind, title)
      values ('${id}', 'added', 'E2E Growth 1')`);

  await logInAsAdmin(page, `growth-${Date.now()}@example.com`);
  await page.goto("/ops/growth");
  for (const heading of ["Families", "Mandirs", "Events and the autopilot"]) {
    await expect(
      page.getByRole("heading", { name: heading, level: 2 }),
    ).toBeVisible();
  }
  const next = page.getByRole("region", { name: "Approach next" });
  await expect(next.getByRole("listitem").first()).toContainText(name);
  await expect(next.getByRole("listitem").first()).toContainText(
    "60 upcoming events",
  );
  await expect(
    page.getByRole("button", { name: "Copy the week as text" }),
  ).toBeVisible();

  clear();
});
