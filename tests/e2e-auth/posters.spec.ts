import { expect, test } from "@playwright/test";
import { logInAsAdmin, sql } from "./helpers";

// Toran types up a forwarded poster for a mandir nobody looks after yet,
// and publishes it. (A committee publishing its own is in
// mandir-admin.spec.ts.) Uses a mandir no other test looks at.
const SLUG = "slough-hindu-mandir";

function nextWeek(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
  }).format(new Date(Date.now() + 7 * 86_400_000));
}

test("Toran publishes a poster for a mandir with no committee", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await logInAsAdmin(page, `posters-${Date.now()}@example.com`);
  await page.goto("/ops/posters");
  // The ways to add events come first; each opens its own form.
  await expect(page.getByRole("heading", { name: "Add events" })).toBeVisible();
  await expect(page.getByLabel("What's happening?")).toHaveCount(0);
  await page.getByRole("link", { name: /^Type it in/ }).click();
  await page.getByRole("combobox", { name: /^Mandir/ }).selectOption(SLUG);
  await page.getByLabel("What's happening?").fill("Navratri garba");
  await page.getByLabel("Date").fill(nextWeek());
  await page.getByLabel("Starts").fill("20:00");
  await page
    .getByText("Add the name and description in Gujarati (optional)")
    .click();
  await page.getByLabel("Name in Gujarati").fill("નવરાત્રી ગરબા");
  await page.getByRole("button", { name: "Add to the queue" }).click();
  await expect(page.getByText("Added to the queue.")).toBeVisible();

  const poster = page
    .getByRole("listitem")
    .filter({ hasText: "Navratri garba" });
  await expect(poster).toContainText("Slough Hindu Mandir");
  await expect(poster).toContainText("No committee yet");
  await expect(poster).toContainText("From: WhatsApp forward");
  await expect(poster.locator('[lang="gu"]')).toHaveText("નવરાત્રી ગરબા");
  await poster.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Published.")).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Navratri garba" }),
  ).toHaveCount(0);

  // It's on the public page, but not marked as confirmed by the mandir.
  await page.goto(`/mandirs/${SLUG}`);
  const event = page.getByRole("article").filter({ hasText: "Navratri garba" });
  await expect(event).toContainText("8pm");
  await expect(event.locator('[lang="gu"]').first()).toHaveText("નવરાત્રી ગરબા");
  await expect(event).not.toContainText("Confirmed by the mandir");
  // Its own page says where it came from.
  await event.getByRole("link").first().click();
  await expect(page.getByText("From a poster or message")).toBeVisible();
});

test("the review queue keeps one copy of each event, and a poster can be fixed first", async ({
  page,
}) => {
  test.setTimeout(120_000);
  // Another mandir no other test looks at.
  const slug = "hindu-cultural-religious-centre-leicester";
  const title = `Diwali deepotsav ${Date.now()}`;
  const addPoster = async (name: string, time: string) => {
    await page.goto("/ops/posters?add=type");
    await page.getByRole("combobox", { name: /^Mandir/ }).selectOption(slug);
    await page.getByLabel("What's happening?").fill(name);
    await page.getByLabel("Date").fill(nextWeek());
    await page.getByLabel("Starts").fill(time);
    await page.getByRole("button", { name: "Add to the queue" }).click();
  };
  await logInAsAdmin(page, `review-${Date.now()}@example.com`);
  for (const time of ["18:00", "19:00"]) {
    await addPoster(title, time);
    await expect(page.getByText("Added to the queue.")).toBeVisible();
  }

  // The same name an hour apart: each says the other is waiting.
  const items = page
    .getByRole("listitem")
    .filter({ has: page.getByText(title, { exact: true }) })
    .filter({ hasText: "Also waiting:" });
  await expect(items).toHaveCount(2);

  // Fix the first one's name and publish it.
  await items.first().getByRole("link", { name: "Fix details" }).click();
  await expect(page).toHaveURL(/fix=/);
  await page.getByLabel("What's happening?").first().fill(`${title} (fixed)`);
  await page.getByRole("button", { name: "Save and publish" }).click();
  await expect(page.getByText("Published.")).toBeVisible();

  // The other may be the published event: Toran says it's the same, and
  // nothing is listed twice.
  const other = page
    .getByRole("listitem")
    .filter({ has: page.getByText(title, { exact: true }) });
  await expect(other).toContainText("This may already be on the page");
  await expect(
    other.getByRole("button", { name: "Publish", exact: true }),
  ).toHaveCount(0);
  await other
    .getByRole("button", { name: "Same event: add what's new to it" })
    .click();
  await expect(page.getByText("It was already on the page")).toBeVisible();

  // Typing it up again is refused outright.
  await addPoster(`${title} (fixed)`, "18:00");
  await expect(
    page.getByText("That event is already on Toran, or already waiting"),
  ).toBeVisible();

  await page.goto(`/mandirs/${slug}`);
  await expect(
    page.getByRole("article").filter({ hasText: title }),
  ).toHaveCount(1);

  // The database refuses an exact copy, however it's added.
  expect(() =>
    sql(
      `insert into public.events (mandir_id, title, starts_at, status)
         select mandir_id, title, starts_at, 'published' from public.events
         where title = '${title} (fixed)'`,
    ),
  ).toThrow();
});

test("Toran previews the weekly digest", async ({ page }) => {
  test.setTimeout(60_000);
  await logInAsAdmin(page, `digest-${Date.now()}@example.com`);
  await page.goto("/ops/digest");
  await expect(
    page.getByRole("heading", { name: "What's on at mandirs" }),
  ).toBeVisible();
  await expect(page.getByText("Nobody receives it yet")).toBeVisible();
  // The WhatsApp version, then the plain text.
  const whatsApp = page.locator("pre").first();
  const plain = page.locator("pre").last();
  await expect(whatsApp).toContainText("*What's on at mandirs*");
  await expect(plain).toContainText("What's on at mandirs:");
  await expect(plain).toContainText("/whats-on");
  await expect(
    page.getByRole("button", { name: "Copy the email" }),
  ).toBeVisible();

  await page.getByRole("combobox", { name: /^Region/ }).selectOption("Wales");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(/region=Wales/);
  await expect(plain).toContainText("(Wales)");
});

test("Toran can review the Gujarati draft", async ({ page }) => {
  test.setTimeout(60_000);
  await logInAsAdmin(page, `translations-${Date.now()}@example.com`);
  await page.goto("/ops/translations");
  await expect(page.getByText("isn't shown on the site")).toBeVisible();
  const line = page.getByRole("listitem").filter({ hasText: "Toran home" });
  await expect(line.locator('[lang="gu"]')).toContainText("મુખ્ય પાનું");
  await expect(
    page.getByRole("button", { name: "Copy the list" }),
  ).toBeVisible();
});

test("a visitor tells us about an event, and Toran sees it in the queue", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  const slug = "iskcon-leicester";
  const visitor = await browser.newPage();
  await visitor.goto(`/mandirs/${slug}`);
  await visitor
    .getByRole("link", { name: "Know about an event here? Tell us →" })
    .click();
  await expect(visitor).toHaveURL(new RegExp(`/mandirs/${slug}/tell-us$`));
  await visitor.getByLabel("What's happening?").fill("Kartik deepotsav");
  await visitor.getByLabel("Date").fill(nextWeek());
  await visitor.getByLabel(/^Starts/).fill("18:00");
  await visitor
    .getByLabel(/Where did you see it/)
    .fill("https://example.org/poster");
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(visitor.getByText("Thank you.")).toBeVisible();

  // Something only spam fills in is quietly thrown away.
  await visitor.goto(`/mandirs/${slug}/tell-us`);
  await visitor.getByLabel("What's happening?").fill("Spam event");
  await visitor.getByLabel("Date").fill(nextWeek());
  await visitor.locator('input[name="company"]').fill("Spam Ltd", {
    force: true,
  });
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(visitor.getByText("Thank you.")).toBeVisible();

  // Not on the public page until someone checks it.
  await visitor.goto(`/mandirs/${slug}`);
  await expect(visitor.getByText("Kartik deepotsav")).toHaveCount(0);

  await logInAsAdmin(page, `reports-${Date.now()}@example.com`);
  await page.goto("/ops/posters");
  const report = page
    .getByRole("listitem")
    .filter({ hasText: "Kartik deepotsav" });
  await expect(report).toContainText("ISKCON Leicester");
  await expect(report).toContainText("From: Sent in by a visitor");
  await expect(report).toContainText("More details on example.org");
  await expect(
    page.getByRole("listitem").filter({ hasText: "Spam event" }),
  ).toHaveCount(0);
  // Toran can't pretend to be a visitor when typing up a poster.
  await page.getByRole("link", { name: /^Type it in/ }).click();
  await expect(page.getByLabel("What's happening?")).toBeVisible();
  await expect(
    page.getByRole("option", { name: "Sent in by a visitor" }),
  ).toHaveCount(0);
  // Tidy up, so the queue is as it was.
  await report.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByText("Discarded.")).toBeVisible();
});

test("Toran publishes several ticked events at once", async ({ page }) => {
  test.setTimeout(120_000);
  // Two mandirs no other test looks at, neither with a committee.
  const stamp = Date.now();
  const posters = [
    { slug: "colchester-hindu-society", title: `Kartik purnima ${stamp}` },
    { slug: "dharma-mandir-newport", title: `Tulsi vivah ${stamp}` },
  ];
  await logInAsAdmin(page, `ticked-${stamp}@example.com`);
  for (const { slug, title } of posters) {
    await page.goto("/ops/posters?add=type");
    await page.getByRole("combobox", { name: /^Mandir/ }).selectOption(slug);
    await page.getByLabel("What's happening?").fill(title);
    await page.getByLabel("Date").fill(nextWeek());
    await page.getByLabel("Starts").fill("19:00");
    await page.getByRole("button", { name: "Add to the queue" }).click();
    await expect(page.getByText("Added to the queue.")).toBeVisible();
  }

  for (const { title } of posters) {
    await page
      .getByRole("listitem")
      .filter({ hasText: title })
      .getByLabel("Tick to publish with the others")
      .check();
  }
  await page.getByRole("button", { name: "Publish the ticked ones" }).click();
  await expect(page.getByText("Published 2 events.")).toBeVisible();
  for (const { slug, title } of posters) {
    await expect(
      page.getByRole("listitem").filter({ hasText: title }),
    ).toHaveCount(0);
    await page.goto(`/mandirs/${slug}`);
    await expect(
      page.getByRole("article").filter({ hasText: title }),
    ).toContainText("7pm");
  }
});

test("Toran publishes everything ready with one press", async ({ page }) => {
  test.setTimeout(120_000);
  const stamp = Date.now();
  const poster = (title: string) =>
    JSON.stringify({
      title,
      date: nextWeek(),
      time: "18:00",
      summary: "",
      repeat: "none",
      until: "",
      from: "whatsapp",
      link: "",
    });
  // Two for mandirs with no committee (ready), and one for a mandir whose
  // committee publishes its own (not Toran's to publish).
  const ready = [
    { slug: "colchester-hindu-society", title: `Gita jayanti ${stamp}` },
    { slug: "dharma-mandir-newport", title: `Dev diwali ${stamp}` },
  ];
  const committee = "sanatan-mandir-crawley-apple-tree-centre";
  sql(
    `update public.mandirs set status = 'claimed' where slug = '${committee}'`,
  );
  sql(
    `insert into public.event_claims (mandir_id, proposed)
       ${[...ready, { slug: committee, title: `For the committee ${stamp}` }]
         .map(
           ({ slug, title }) =>
             `select id, '${poster(title)}'::jsonb from public.mandirs where slug = '${slug}'`,
         )
         .join(" union all ")}`,
  );
  await logInAsAdmin(page, `publish-all-${stamp}@example.com`);
  await page.goto("/ops/posters");
  // It asks first.
  let asked = "";
  page.once("dialog", (dialog) => {
    asked = dialog.message();
    void dialog.accept();
  });
  await page
    .getByRole("button", { name: /^Publish all ready \(\d+\)$/ })
    .click();
  await expect(page.getByText(/^Published \d+ events?\./)).toBeVisible();
  expect(asked).toContain("go on the mandirs' pages straight away");
  for (const { slug, title } of ready) {
    await expect(page.getByText(title)).toHaveCount(0);
    await page.goto(`/mandirs/${slug}`);
    await expect(
      page.getByRole("article").filter({ hasText: title }),
    ).toContainText("6pm");
  }
  // The committee's one is still waiting for them.
  await page.goto("/ops/posters");
  await expect(page.getByText(`For the committee ${stamp}`)).toBeVisible();
  // Tidy up, so the queue and the mandir are as they were.
  sql(
    `update public.event_claims set status = 'rejected' where proposed->>'title' = 'For the committee ${stamp}'`,
  );
  sql(
    `update public.mandirs set status = 'listed' where slug = '${committee}'`,
  );
});

test("Toran clears the events whose date has passed in one go", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const stamp = Date.now();
  // A mandir no other test looks at.
  const slug = "sanatan-mandir-crawley-apple-tree-centre";
  const poster = (title: string, date: string) =>
    JSON.stringify({
      title,
      date,
      time: "19:00",
      summary: "",
      repeat: "",
      until: "",
      from: "whatsapp",
      link: "",
    });
  const lastWeek = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
  }).format(new Date(Date.now() - 7 * 86_400_000));
  sql(
    `insert into public.event_claims (mandir_id, proposed)
       select id, '${poster(`Old garba ${stamp}`, lastWeek)}'::jsonb from public.mandirs where slug = '${slug}'
       union all
       select id, '${poster(`New garba ${stamp}`, nextWeek())}'::jsonb from public.mandirs where slug = '${slug}'`,
  );
  await logInAsAdmin(page, `past-${stamp}@example.com`);
  await page.goto("/ops/posters");
  const past = page.getByRole("region", { name: /^Date has passed/ });
  await past.getByText(/^See (it|them)$/).click();
  await expect(past).toContainText(`Old garba ${stamp}`);
  // Not mixed in with what's still to check.
  const waiting = page.getByRole("region", { name: /^Waiting to be checked/ });
  await expect(waiting.getByText(`Old garba ${stamp}`)).toHaveCount(0);
  await expect(waiting.getByText(`New garba ${stamp}`)).toBeVisible();

  await past.getByRole("button", { name: /^Discard (it|all \d+)$/ }).click();
  await expect(page.getByText(/whose date had passed/)).toBeVisible();
  await expect(
    page.getByRole("region", { name: /^Date has passed/ }),
  ).toHaveCount(0);
  await expect(page.getByText(`New garba ${stamp}`)).toBeVisible();
  // Kept as discarded, so reading the same poster again doesn't queue it.
  expect(
    sql(
      `select status from public.event_claims where proposed->>'title' = 'Old garba ${stamp}'`,
    ),
  ).toBe("rejected");
  // Tidy up, so the queue is as it was.
  sql(
    `update public.event_claims set status = 'rejected' where proposed->>'title' = 'New garba ${stamp}'`,
  );
});

test("Toran empties the queue to start afresh", async ({ page }) => {
  const stamp = Date.now();
  const slug = "dharma-mandir-newport";
  const poster = (title: string, date: string) =>
    JSON.stringify({
      title,
      date,
      time: "19:00",
      summary: "",
      repeat: "none",
      until: "",
      from: "whatsapp",
      link: "",
    });
  sql(
    `insert into public.event_claims (mandir_id, proposed)
       select id, '${poster(`Old patrika ${stamp}`, nextWeek())}'::jsonb from public.mandirs where slug = '${slug}'`,
  );
  await logInAsAdmin(page, `empty-${stamp}@example.com`);
  await page.goto("/ops/posters");
  await expect(page.getByText(`Old patrika ${stamp}`)).toBeVisible();
  // It asks first.
  let asked = "";
  page.once("dialog", (dialog) => {
    asked = dialog.message();
    void dialog.accept();
  });
  await page
    .getByRole("button", { name: /^Discard everything waiting \(\d+\)$/ })
    .click();
  await expect(
    page.getByText(/^Discarded all \d+\. The queue is empty/),
  ).toBeVisible();
  expect(asked).toContain("None of them will be published");
  await expect(page.getByText(`Old patrika ${stamp}`)).toHaveCount(0);
  // Discarded, not deleted, with a note saying why.
  expect(
    sql(
      `select status || ' ' || note from public.event_claims where proposed->>'title' = 'Old patrika ${stamp}'`,
    ),
  ).toBe("rejected Discarded: Toran emptied the queue.");
});
