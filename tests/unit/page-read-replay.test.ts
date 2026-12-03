import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { waitReasons, type FestivalDates } from "@/lib/ai-checks";
import { joinRuns, toEventInputs } from "@/lib/poster-reader";

// The replay (Phase 5 of Toran's AI checks, the free part): what Toran's
// page reader really read from 54 pages of mandir websites on 2 December
// 2026 (tests/fixtures/page-reads/2026-12-02.json), put through Toran's
// own handling of an AI read, with no AI call: the answer checked and
// tidied, a day-by-day run joined into one event, and its checks deciding
// whether each event goes on by itself or waits, and why. Any change to
// that handling that changes a decision shows up here, against the
// decisions file next to it. When a change is meant, look at the
// difference, then update it with `pnpm vitest run -u`.

type Recording = {
  read_on: string;
  festivals: FestivalDates[];
  pages: {
    url: string;
    events: { title: string; date: string; time: string }[];
  }[];
};

const FIXTURE = "tests/fixtures/page-reads/2026-12-02";
const recording: Recording = JSON.parse(
  readFileSync(`${FIXTURE}.json`, "utf8"),
);
const today = recording.read_on;

// What Toran makes of one page's read.
function replay(page: Recording["pages"][number]) {
  return joinRuns(toEventInputs({ events: page.events }, today)).map((e) => {
    const waits = waitReasons(e, e.notes ?? {}, {
      today,
      festivals: recording.festivals,
      lookAlike: false,
      held: [],
    });
    return {
      title: e.title,
      date: e.date,
      time: e.time,
      ...(e.repeat !== "none" && { repeat: e.repeat, until: e.until }),
      kind: e.kind,
      decision: waits.length ? `waits: ${waits.join(", ")}` : "goes on",
    };
  });
}

const decisions = recording.pages
  .map((page) => ({ url: page.url, events: replay(page) }))
  .filter((page) => page.events.length);

describe("replaying what the page reader read on 2 December 2026", () => {
  it("makes the same decisions as before", async () => {
    await expect(`${JSON.stringify(decisions, null, 1)}\n`).toMatchFileSnapshot(
      `../../${FIXTURE}.decisions.json`,
    );
  });

  it("puts nothing on that's already happened", () => {
    for (const page of decisions) {
      for (const e of page.events) {
        if (e.date < today) expect(e.decision).toMatch(/^waits/);
      }
    }
  });

  it("joins a festival read day by day into one event", () => {
    const runs = decisions.flatMap((page) =>
      page.events.filter((e) => e.title === "Thirupaavai Sewa"),
    );
    expect(runs.length).toBeGreaterThan(0);
    for (const run of runs) expect(run).toMatchObject({ repeat: "daily" });
  });

  it("reads every recorded event, and loses none but those it joins", () => {
    const read = recording.pages.reduce((n, p) => n + p.events.length, 0);
    const kept = decisions.reduce((n, p) => n + p.events.length, 0);
    expect(read).toBe(192);
    expect(kept).toBeGreaterThan(0);
    expect(kept).toBeLessThan(read);
  });
});
