import { expect, test } from "@playwright/test";
import { logIn, logInAsAdmin, sql } from "./helpers";

// Someone asking to look after a mandir's page from an email address on
// the mandir's own web address: Toran's admin sees that, so they can
// approve at a glance. Anyone else: check with the mandir first. Uses a
// mandir no other test looks at.

const SLUG = "indian-community-association-of-dorset-icad-bournemouth";

test("a claim from the mandir's own web address is marked", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  sql(`delete from public.mandir_claims where mandir_id = '${id}';
    update public.mandirs set status = 'listed', website = 'https://www.icad-e2e.example/'
      where id = '${id}'`);

  const member = await browser.newPage();
  await logIn(
    member,
    `secretary-${Date.now()}@icad-e2e.example`,
    `/mandirs/${SLUG}/claim`,
  );
  await member.getByLabel("Your role at the mandir").fill("Secretary");
  await member.getByLabel(/I'm on this mandir's committee/).check();
  await member.getByLabel(/I agree that Toran can record/).check();
  await member.getByRole("button", { name: "Send request" }).click();
  await expect(member.getByText("We've got your request")).toBeVisible();

  const admin = await browser.newPage();
  await logInAsAdmin(admin, `claims-${Date.now()}@example.com`);
  await admin.goto("/ops");
  const claim = admin
    .getByRole("region", { name: "Mandir claims to check" })
    .getByRole("listitem")
    .filter({ hasText: "Secretary" })
    .filter({ hasText: "icad-e2e.example" });
  await expect(
    claim.getByText(
      "Their email is on the mandir's own web address (icad-e2e.example)",
    ),
  ).toBeVisible();

  // The same mandir, asked from an address anyone can have: checked first.
  sql(
    `update public.mandir_claims set status = 'rejected' where mandir_id = '${id}'`,
  );
  const other = await browser.newPage();
  await logIn(
    other,
    `helper-${Date.now()}@example.com`,
    `/mandirs/${SLUG}/claim`,
  );
  await other.getByLabel("Your role at the mandir").fill("Volunteer");
  await other.getByLabel(/I'm on this mandir's committee/).check();
  await other.getByLabel(/I agree that Toran can record/).check();
  await other.getByRole("button", { name: "Send request" }).click();
  await expect(other.getByText("We've got your request")).toBeVisible();
  await admin.goto("/ops");
  const second = admin
    .getByRole("region", { name: "Mandir claims to check" })
    .getByRole("listitem")
    .filter({ hasText: "Volunteer" });
  await expect(
    second.getByText(/Their email isn't on the mandir's web address/),
  ).toBeVisible();

  sql(`delete from public.mandir_claims where mandir_id = '${id}'`);
});
