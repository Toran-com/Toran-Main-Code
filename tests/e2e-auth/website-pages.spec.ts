import { expect, test } from "@playwright/test";
import { createRobotClient } from "../../lib/supabase/robot";
import type { CheckResult } from "../../lib/website-check";
import {
  aiBudgetLeft,
  readWebsiteTexts,
  syncWebsite,
  type Connection,
} from "../../lib/website-connect";
import type { ReadResult } from "../../lib/poster-reader";
import { londonDate } from "../../lib/london";
import { sql } from "./helpers";

// Reading the dates a connected website only writes out on its pages
// (decision 0037), against the real database: the website and the AI are
// made up here (tests can't reach either), and everything after them is
// the real thing. A page is read once, not again while its words stay the
// same, again when they change, and not at all once the month's budget
// can't cover a read. Uses a mandir no other test looks at.
const SLUG = "hindu-samaj-sheffield-and-district";
const WEBSITE = "https://pages.example/";
const PAGE = `${WEBSITE}festivals`;
// Spending is recorded at this time, so it doesn't count towards this
// month's real budget, and is easy to clear away.
const THEN = new Date("2020-01-15T12:00:00Z");

const inDays = (days: number) =>
  londonDate(new Date(Date.now() + days * 86_400_000));

const night = (words: string): CheckResult => ({
  outcome: "none",
  events: [],
  documents: [],
  pagesRead: 2,
  texts: [{ url: PAGE, words }],
  notes: [],
});

test("dates written on a website's pages are read once each time they change, within the budget", async () => {
  test.setTimeout(60_000);
  const db = createRobotClient();
  expect(db, "needs SUPABASE_SECRET_KEY").not.toBeNull();
  const id = sql(`select id from public.mandirs where slug = '${SLUG}'`);
  sql(`update public.mandirs set status = 'claimed' where id = '${id}'`);
  sql(`delete from public.website_connections where mandir_id = '${id}'`);
  sql(`delete from public.website_reads where mandir_id = '${id}'`);
  sql(`delete from public.event_claims where mandir_id = '${id}'`);
  sql(`delete from public.ai_spend where at < '2021-01-01'`);
  sql(
    `insert into public.website_connections (mandir_id, website, read_posters)
       values ('${id}', '${WEBSITE}', true)`,
  );
  const mandir = { id, slug: SLUG, name: "Hindu Samaj", town: "Sheffield" };
  const connection: Connection = {
    mandir_id: id,
    website: WEBSITE,
    auto_publish: false,
    read_posters: true,
  };
  const sync = (words: string) =>
    syncWebsite(db!, mandir, connection, { check: async () => night(words) });

  // The made-up AI: it reads one event, and says what the read used.
  const asked: string[] = [];
  const read = async (words: string): Promise<ReadResult> => {
    asked.push(words);
    return {
      ok: true,
      events: [
        {
          title: "E2E Pages Diwali",
          date: inDays(20),
          time: "19:00",
          summary: "",
          repeat: "none",
          until: "",
          title_gu: "",
          summary_gu: "",
          kind: "festival",
        },
      ],
      usage: {
        model: "claude-haiku-5-5",
        input_tokens: 3000,
        output_tokens: 1000,
      },
    };
  };
  // Posting straight away (decision 0038) is tested on its own
  // (auto-post.spec.ts): here what's read waits, to check what's kept.
  const env = {
    ANTHROPIC_API_KEY: "test",
    PAGE_TEXT_MODEL: "claude-haiku-5-5",
    AI_AUTO_POST: "off",
  };
  const words = `Diwali on ${inDays(20)} at 7pm. Annakut the next day.`;

  // Night 1: the page is new, so it's read, and its event waits.
  let summary = await sync(words);
  expect(summary.textsLeft).toHaveLength(1);
  const budget = { left: 1000 };
  let pages = await readWebsiteTexts(db!, mandir, summary.textsLeft, budget, {
    read,
    now: THEN,
    env,
  });
  expect(pages).toEqual({
    read: 1,
    added: 1,
    capped: false,
    failed: 0,
    unread: 0,
  });
  expect(budget.left).toBeCloseTo(1000 - 0.07, 2);
  expect(
    sql(
      `select proposed ->> 'from' || '|' || (proposed ->> 'read') || '|' || status
         from public.event_claims where mandir_id = '${id}'`,
    ),
  ).toBe("website|machine|pending");
  expect(
    sql(
      `select length(text_hash) from public.website_reads
         where mandir_id = '${id}' and url = '${PAGE}'`,
    ),
  ).toBe("64");
  expect(
    sql(
      `select model || '|' || pence from public.ai_spend where at < '2021-01-01'`,
    ),
  ).toBe("claude-haiku-5-5|0.07");

  // Night 2: the same words, so nothing is read.
  summary = await sync(words);
  expect(summary.textsLeft).toEqual([]);

  // Night 3: the page changed, so it's read again.
  summary = await sync(`${words} Navratri from ${inDays(40)}.`);
  expect(summary.textsLeft).toHaveLength(1);

  // But not when the month's budget can't cover a whole read.
  pages = await readWebsiteTexts(
    db!,
    mandir,
    summary.textsLeft,
    { left: 0.05 },
    { read, now: THEN, env },
  );
  expect(pages).toEqual({
    read: 0,
    added: 0,
    capped: true,
    failed: 0,
    unread: 0,
  });
  expect(asked).toHaveLength(1);

  // What's left of a month's budget: the limit less what was spent.
  expect(await aiBudgetLeft(db!, THEN)).toBeCloseTo(
    Number(sql(`select monthly_cap_pence from public.ai_budget`)) - 0.07,
    2,
  );

  // A committee that said no to AI reading gets none.
  const off = await syncWebsite(
    db!,
    mandir,
    { ...connection, read_posters: false },
    { check: async () => night("Something else entirely, 1 Jan and 2 Feb.") },
  );
  expect(off.textsLeft).toEqual([]);

  sql(`delete from public.ai_spend where at < '2021-01-01'`);
  sql(`delete from public.event_claims where mandir_id = '${id}'`);
  sql(`delete from public.website_reads where mandir_id = '${id}'`);
  sql(`delete from public.website_connections where mandir_id = '${id}'`);
});
