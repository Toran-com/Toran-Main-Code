import { describe, expect, it } from "vitest";
import { mentionsFestival } from "@/lib/festival-words";
import {
  firstDays,
  specialFirstEachDay,
  datesFor,
  dayFrom,
  dayHeading,
  groupByDay,
  inTimeOrder,
  nearestFirstEachDay,
  nearTo,
  onDay,
  onDays,
  pinsFor,
  radiusFrom,
  whenFrom,
  regionCounts,
} from "@/lib/whats-on-view";
import type { ListedEvent } from "@/lib/whats-on";

const event = (
  id: string,
  next: string,
  where: { latitude: number | null; longitude: number | null },
): ListedEvent => ({
  id,
  title: id,
  title_gu: null,
  summary: null,
  kind: "other",
  confirmed_at: null,
  origin: null,
  all_day: false,
  status: "published",
  recurrence: null,
  link: null,
  languages: [],
  next_starts_at: next,
  mandir: { slug: id, name: id, town: "T", region: "R", ...where },
});

const leicester = { latitude: 52.6369, longitude: -1.1398 };
const london = { latitude: 51.5074, longitude: -0.1278 };

describe("nearTo", () => {
  const events = [
    event("leicester", "2026-10-17T18:00:00Z", leicester),
    event("london", "2026-10-17T19:00:00Z", london),
    event("unmapped", "2026-10-17T20:00:00Z", {
      latitude: null,
      longitude: null,
    }),
  ];
  it("keeps events within the distance, with miles", () => {
    const near = nearTo(events, { latitude: 52.64, longitude: -1.13 }, 15);
    expect(near.map((e) => e.id)).toEqual(["leicester"]);
    expect(near[0].miles).toBeLessThan(1);
  });
  it("keeps everything when there's no postcode", () => {
    expect(nearTo(events, null, 15)).toHaveLength(3);
  });
});

describe("days", () => {
  const now = new Date("2026-10-13T09:00:00Z");
  it("names today and tomorrow in UK time", () => {
    expect(dayHeading("2026-10-13T23:30:00Z", now)).toBe("Tomorrow"); // 00.30 BST on the 14th
    expect(dayHeading("2026-10-13T18:00:00Z", now)).toBe("Today");
    expect(dayHeading("2026-10-17T18:00:00Z", now)).toBe("Saturday 17 October");
  });
  it("groups events by day", () => {
    const groups = groupByDay(
      [
        { next_starts_at: "2026-10-13T10:00:00Z" },
        { next_starts_at: "2026-10-13T18:00:00Z" },
        { next_starts_at: "2026-10-17T18:00:00Z" },
      ],
      now,
    );
    expect(groups.map((g) => [g.day, g.heading, g.events.length])).toEqual([
      ["2026-10-13", "Today", 2],
      ["2026-10-17", "Saturday 17 October", 1],
    ]);
  });
  it("keeps a chosen day only if it's a real date", () => {
    expect(dayFrom("2026-11-08")).toBe("2026-11-08");
    expect(dayFrom("2026-13-40")).toBe("");
    expect(dayFrom("8 Nov")).toBe("");
    expect(dayFrom(undefined)).toBe("");
  });
  it("picks one day's events, in UK time", () => {
    const events = [
      { next_starts_at: "2026-11-07T23:30:00Z" }, // 23.30 on the 7th (GMT)
      { next_starts_at: "2026-11-08T10:00:00Z" },
      { next_starts_at: "2026-11-09T10:00:00Z" },
    ];
    expect(onDay(events, "2026-11-08")).toEqual([events[1]]);
    expect(onDay(events, "")).toEqual(events);
  });
  it("counts events by area, most first", () => {
    const at = (region: string) => ({ mandir: { region } });
    expect(
      regionCounts([
        at("London"),
        at("Wales"),
        at("London"),
        at("East Midlands"),
      ]),
    ).toEqual([
      { region: "London", count: 2 },
      { region: "East Midlands", count: 1 },
      { region: "Wales", count: 1 },
    ]);
  });
  it("only allows the offered distances", () => {
    expect(radiusFrom("30")).toBe(30);
    expect(radiusFrom("999")).toBe(15);
  });
});

describe("mentionsFestival", () => {
  it("recognises festival words", () => {
    expect(mentionsFestival("navratri", "Garba night with live band")).toBe(
      true,
    );
    expect(mentionsFestival("diwali", "Deepavali celebrations")).toBe(true);
    expect(mentionsFestival("diwali", "Weekly aarti")).toBe(false);
    expect(mentionsFestival("navratri", "Three Garbas this week")).toBe(true);
  });

  it("matches whole words only", () => {
    expect(mentionsFestival("holi", "Holi milan")).toBe(true);
    expect(mentionsFestival("holi", "School holiday club")).toBe(false);
    expect(mentionsFestival("holi", "Holidays")).toBe(false);
    expect(mentionsFestival("navratri", "Garbage collection")).toBe(false);
    expect(
      mentionsFestival("raksha-bandhan", "Rakhi making for children"),
    ).toBe(true);
  });
});

describe("nearestFirstEachDay", () => {
  it("keeps the days in order, nearest first within each", () => {
    const at = { latitude: 52.64, longitude: -1.13 };
    const sorted = nearestFirstEachDay(
      nearTo(
        [
          event("london-sat", "2026-10-17T10:00:00Z", london),
          event("leicester-sat", "2026-10-17T19:00:00Z", leicester),
          event("london-sun", "2026-10-18T09:00:00Z", london),
          event("leicester-sun", "2026-10-18T20:00:00Z", leicester),
        ],
        at,
        200,
      ),
    );
    expect(sorted.map((e) => e.id)).toEqual([
      "leicester-sat",
      "london-sat",
      "leicester-sun",
      "london-sun",
    ]);
  });
});

describe("inTimeOrder", () => {
  it("lays a day out by the clock, all-day events first", () => {
    const e = (id: string, time: string, all_day = false) => ({
      id,
      next_starts_at: `2026-12-23T${time}:00Z`,
      all_day,
    });
    const day = [e("bhajan", "19:30"), e("fair", "00:00", true)];
    expect(
      inTimeOrder([e("katha", "18:00"), ...day, e("class", "09:30")]).map(
        (x) => x.id,
      ),
    ).toEqual(["fair", "class", "katha", "bhajan"]);
  });
});

describe("pinsFor", () => {
  const at = (id: string, mandir: string, status = "published") => ({
    ...event(id, "2026-11-14T18:00:00Z", leicester),
    status,
    mandir: { ...event(id, "", leicester).mandir, slug: mandir, name: mandir },
  });

  it("puts each mandir's events on one pin, its first three listed", () => {
    const pins = pinsFor([
      at("a", "one"),
      at("b", "two"),
      at("c", "one"),
      at("d", "one"),
      at("e", "one"),
    ]);
    expect(pins.map((p) => [p.slug, p.count, p.events.length])).toEqual([
      ["one", 4, 3],
      ["two", 1, 1],
    ]);
    expect(pins[0].events[0]).toEqual({
      when: "Sat 14 Nov, 6pm",
      title: "a",
      path: "/mandirs/one/events/a",
    });
    expect(pins[0].more).toBe("/mandirs/one");
  });

  it("leaves out cancelled events and mandirs not on the map", () => {
    const nowhere = {
      ...event("x", "2026-11-14T18:00:00Z", {
        latitude: null,
        longitude: null,
      }),
    };
    expect(pinsFor([at("a", "one", "cancelled"), nowhere])).toEqual([]);
  });
});

describe("today and this weekend", () => {
  it("reads only the two choices", () => {
    expect(whenFrom("today")).toBe("today");
    expect(whenFrom("weekend")).toBe("weekend");
    expect(whenFrom("tomorrow")).toBe("");
    expect(whenFrom(undefined)).toBe("");
  });

  it("works out the dates", () => {
    // Wednesday 28 October 2026.
    expect(datesFor("today", "2026-10-28")).toEqual(["2026-10-28"]);
    expect(datesFor("weekend", "2026-10-28")).toEqual([
      "2026-10-31",
      "2026-11-01",
    ]);
    // On Saturday, the rest of the weekend; on Sunday, just Sunday.
    expect(datesFor("weekend", "2026-10-31")).toEqual([
      "2026-10-31",
      "2026-11-01",
    ]);
    expect(datesFor("weekend", "2026-11-01")).toEqual(["2026-11-01"]);
    // Friday: the weekend ahead, across a month's end.
    expect(datesFor("weekend", "2026-10-30")).toEqual([
      "2026-10-31",
      "2026-11-01",
    ]);
    expect(datesFor("", "2026-10-28")).toEqual([]);
  });

  it("keeps the events on those dates (London time)", () => {
    const events = [
      event("fri", "2026-10-30T19:00:00Z", leicester),
      // 11:30pm on Saturday in London is still Saturday.
      event("sat-late", "2026-10-31T23:30:00Z", leicester),
      event("sun", "2026-11-01T10:00:00Z", leicester),
      event("mon", "2026-11-02T10:00:00Z", leicester),
    ];
    expect(
      onDays(events, ["2026-10-31", "2026-11-01"]).map((e) => e.id),
    ).toEqual(["sat-late", "sun"]);
    expect(onDays(events, [])).toHaveLength(4);
  });
});

describe("a long list", () => {
  const on = (day: string, recurrence: string | null = null, id = day) => ({
    id,
    next_starts_at: `${day}T18:00:00Z`,
    recurrence,
  });

  it("puts one-off events before weekly ones, and daily ones last", () => {
    const day = "2026-12-21";
    expect(
      specialFirstEachDay([
        on(day, "RRULE:FREQ=DAILY;UNTIL=20271201", "aarti"),
        on(day, "RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20271201", "class"),
        on(day, null, "katha"),
      ]).map((e) => e.id),
    ).toEqual(["katha", "class", "aarti"]);
  });

  it("stops after its first days with events", () => {
    const events = ["2026-12-21", "2026-12-21", "2026-12-23", "2027-01-14"].map(
      (d) => on(d),
    );
    expect(firstDays(events, 2)).toHaveLength(3);
    expect(firstDays(events, 7)).toHaveLength(4);
  });
});
