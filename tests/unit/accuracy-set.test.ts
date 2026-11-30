import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkWebsite } from "@/lib/website-check";
import {
  addScores,
  score,
  shares,
  shownDates,
  type Answer,
  type Score,
} from "../accuracy/score";
import { savedFetch, type SavedSite } from "../accuracy/sites";

// The accuracy test set (decision 0035): real mandirs' websites, saved
// (event data only), read by Toran as if it were the day they were saved,
// and scored against right answers worked out separately
// (scripts/accuracy-answers.py). Toran must do at least as well as it
// did when the scores were last written down (tests/fixtures/accuracy/
// scores.json); to write down better ones, run
//   UPDATE_ACCURACY=1 pnpm vitest run tests/unit/accuracy-set.test.ts

// Saved sites are read offline: every name looks up to a public address.
vi.mock("node:dns/promises", () => ({
  lookup: async () => [{ address: "93.184.216.34", family: 4 }],
}));

const ROOT = join(__dirname, "..", "fixtures", "accuracy");
const SITES = join(ROOT, "sites");
const SCORES = join(ROOT, "scores.json");

type Written = {
  total: ReturnType<typeof shares>;
  sites: Record<string, Score>;
};

const sites = readdirSync(SITES)
  .filter((f) => f.endsWith(".json"))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(SITES, f), "utf8")) as SavedSite);
const answersFor = (slug: string): Answer[] =>
  (
    JSON.parse(readFileSync(join(ROOT, "answers", `${slug}.json`), "utf8")) as {
      answers: Answer[];
    }
  ).answers;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function read(site: SavedSite): Promise<Score> {
  const now = new Date(site.savedAt);
  vi.useFakeTimers({ toFake: ["Date"], now });
  vi.stubGlobal("fetch", savedFetch(site));
  const result = await checkWebsite(site.website, now);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  return score(answersFor(site.slug), shownDates(result.events, now));
}

describe("the accuracy test set", () => {
  it("reads real mandirs' websites at least as well as before", async () => {
    const scores: Record<string, Score> = {};
    for (const site of sites) scores[site.slug] = await read(site);
    const total = shares(addScores(Object.values(scores)));

    if (process.env.UPDATE_ACCURACY) {
      const written: Written = { total, sites: scores };
      writeFileSync(SCORES, `${JSON.stringify(written, null, 1)}\n`);
    }
    const before = JSON.parse(readFileSync(SCORES, "utf8")) as Written;
    // A table to read in the test's output.
    console.table(
      Object.fromEntries(
        Object.entries(total).map(([k, v]) => [
          k,
          {
            now: `${(v * 100).toFixed(1)}%`,
            before: `${((before.total[k as keyof typeof total] ?? 0) * 100).toFixed(1)}%`,
          },
        ]),
      ),
    );
    for (const [measure, share] of Object.entries(total)) {
      expect(share, `overall ${measure}`).toBeGreaterThanOrEqual(
        before.total[measure as keyof typeof total] - 1e-9,
      );
    }
    for (const [slug, s] of Object.entries(scores)) {
      const was = before.sites[slug];
      expect(was, `${slug} has scores written down`).toBeDefined();
      const [now, then] = [shares(s), shares(was)];
      for (const measure of Object.keys(now) as (keyof typeof now)[]) {
        expect(now[measure], `${slug}: ${measure}`).toBeGreaterThanOrEqual(
          then[measure] - 1e-9,
        );
      }
    }
  }, 120_000);
});
