import { describe, expect, it } from "vitest";
import { change, growth, growthText } from "@/lib/growth";
import type { OutreachMandir } from "@/lib/outreach";

// "How Toran is doing" (decision 0043): the week in numbers.

const mandir = (over: Partial<OutreachMandir>): OutreachMandir => ({
  id: "m",
  slug: "m",
  name: "Mandir",
  town: "Leicester",
  region: "East Midlands",
  status: "listed",
  website: "https://m.example/",
  committee: 0,
  linked: false,
  hasTimes: false,
  upcoming: 0,
  fromWebsite: 0,
  views: 0,
  followers: 0,
  asks: 0,
  ...over,
});

const input = {
  weekFrom: "2026-11-30",
  weekTo: "2026-12-06",
  views: { now: 1200, before: 1000 },
  saves: { now: 40, before: 40 },
  shares: { now: 15, before: 0 },
  mandirs: [
    mandir({
      slug: "a",
      name: "A",
      committee: 2,
      linked: true,
      upcoming: 6,
      hasTimes: true,
    }),
    mandir({ slug: "b", name: "B", linked: true, upcoming: 9, views: 300 }),
    mandir({ slug: "c", name: "C" }),
  ],
  addedByOrigin: { website: 20, poster: 3, mandir: 4, visitor: 1, aarti: 50 },
  autopilot: { added: 18, cancelled: 2, times: 5 },
  spentPence: 240,
  capPence: 1000,
};

describe("growth", () => {
  it("adds up the week", () => {
    const g = growth(input);
    expect(g.mandirs).toEqual({
      listed: 3,
      withCommittee: 1,
      read: 2,
      withEvents: 2,
      withTimes: 1,
    });
    // Daily aarti events aren't counted as events added.
    expect(g.events).toEqual({ upcoming: 15, byToran: 23, byPeople: 5 });
    expect(g.autopilot.changes).toBe(25);
    // The mandirs to approach: no committee yet, most done for first.
    expect(g.next.map((m) => m.slug)).toEqual(["b", "c"]);
  });

  it("says how each figure changed on last week", () => {
    expect(change({ now: 1200, before: 1000 })).toBe("+20% on last week");
    expect(change({ now: 40, before: 40 })).toBe("same as last week");
    expect(change({ now: 15, before: 0 })).toBe("none the week before");
    expect(change({ now: 5, before: 10 })).toBe("-50% on last week");
  });

  it("reads as text to paste", () => {
    const text = growthText(growth(input), "https://toran.org.uk");
    expect(text).toContain("Toran, the week of 2026-11-30 to 2026-12-06");
    expect(text).toContain(
      "- 1,200 views of mandirs' pages and events (+20% on last week)",
    );
    expect(text).toContain(
      "- 23 added this week by Toran from websites and posters, 5 by people",
    );
    expect(text).toContain("- B, Leicester: 9 upcoming events, 300 views");
    expect(text).toContain("AI reading this month: £2.40 of £10.00");
  });
});
