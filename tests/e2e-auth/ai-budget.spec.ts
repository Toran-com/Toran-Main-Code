import { expect, test } from "@playwright/test";
import { logInAsAdmin, sql } from "./helpers";

// Toran admins see what reading websites' pages with AI has cost this
// month, and change the monthly limit (decision 0037), on /ops/websites.
test("a Toran admin sees AI spending and changes the monthly limit", async ({
  page,
}) => {
  test.setTimeout(90_000);
  sql(`update public.ai_budget set monthly_cap_pence = 1000`);
  sql(`delete from public.ai_spend where model = 'e2e-budget'`);
  sql(
    `insert into public.ai_spend (job, model, input_tokens, output_tokens, pence)
       values ('page_text', 'e2e-budget', 3000, 1000, 256)`,
  );
  await logInAsAdmin(page, `ai-budget-${Date.now()}@example.com`);
  await page.goto("/ops/websites");

  const section = page.getByRole("region", {
    name: "Reading dates written on pages",
  });
  // Other tests may have spent a little too, so at least what was added.
  const spent = section.getByText(/^£\d+\.\d\d$/).first();
  await expect(spent).toBeVisible();
  expect(Number((await spent.textContent())!.slice(1))).toBeGreaterThanOrEqual(
    2.56,
  );
  await expect(section.getByText("£10.00", { exact: true })).toBeVisible();

  const limit = section.getByRole("textbox", {
    name: /Change the monthly limit/,
  });
  await limit.fill("25");
  await section.getByRole("button", { name: "Save limit" }).click();
  await expect(page.getByText("The monthly limit is saved.")).toBeVisible();
  await expect(section.getByText("£25.00", { exact: true })).toBeVisible();
  expect(sql(`select monthly_cap_pence from public.ai_budget`)).toBe("2500");

  // Nonsense isn't saved.
  await limit.fill("lots");
  await section.getByRole("button", { name: "Save limit" }).click();
  await expect(
    page.getByText("Couldn't save that. Give a sum from £0 to £1,000."),
  ).toBeVisible();
  expect(sql(`select monthly_cap_pence from public.ai_budget`)).toBe("2500");

  sql(`update public.ai_budget set monthly_cap_pence = 1000`);
  sql(`delete from public.ai_spend where model = 'e2e-budget'`);
});
