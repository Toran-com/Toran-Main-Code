import { describe, expect, it } from "vitest";
import type { FoundEvent } from "@/lib/website-events";
import { fitRepeat, groupSeries, seriesKey } from "@/lib/website-series";

// Thursday 26 November 2026.
const TODAY = "2026-11-26";

const listing = (date: string, over: Partial<FoundEvent> = {}): FoundEvent => ({
  title: "Sunday Love Feast",
  date,
  time: "11:30",
  summary: "",
  link: `https://mandir.example/events/love-feast-${date}`,
  kind: "other",
  key: `tribe:${date}`,
  ...over,
});

const sundays = ["2026-11-29", "2026-12-06", "2026-12-13", "2026-12-20"];

describe("fitRepeat", () => {
  it("finds the repeat the dates follow", () => {
    expect(fitRepeat(sundays)).toEqual({
      rule: "FREQ=WEEKLY;BYDAY=SU",
      skipped: [],
    });
    expect(fitRepeat(["2026-11-29", "2026-12-13", "2026-12-27"])?.rule).toBe(
      "FREQ=WEEKLY;INTERVAL=2;BYDAY=SU",
    );
    // The first Saturday of each month.
    expect(fitRepeat(["2026-12-05", "2027-01-02", "2027-02-06"])?.rule).toBe(
      "FREQ=MONTHLY;BYDAY=1SA",
    );
    // The last Sunday of each month.
    expect(fitRepeat(["2026-11-29", "2026-12-27", "2027-01-31"])?.rule).toBe(
      "FREQ=MONTHLY;BYDAY=-1SU",
    );
    // Three nights in a row.
    expect(fitRepeat(["2027-10-06", "2027-10-07", "2027-10-08"])?.rule).toBe(
      "FREQ=DAILY",
    );
  });

  it("allows a week off now and then", () => {
    expect(
      fitRepeat([
        "2026-11-29",
        "2026-12-06",
        "2026-12-13",
        // not the 20th
        "2026-12-27",
      ]),
    ).toEqual({ rule: "FREQ=WEEKLY;BYDAY=SU", skipped: ["2026-12-20"] });
  });

  it("doesn't make a pattern out of dates that don't follow one", () => {
    // Ekadashi follows the moon.
    expect(
      fitRepeat(["2026-12-01", "2026-12-15", "2026-12-31", "2027-01-14"]),
    ).toBe(null);
    // Thursdays, but on and off (Bhaktivedanta Manor's concerts).
    expect(
      fitRepeat(["2026-12-03", "2026-12-17", "2027-01-07", "2027-01-21"]),
    ).toBe(null);
    // Mostly weeks off.
    expect(
      fitRepeat(["2026-11-29", "2026-12-27", "2027-01-24"])?.rule,
    ).not.toBe("FREQ=WEEKLY;BYDAY=SU");
  });
});

describe("groupSeries", () => {
  it("makes one repeating event of an event listed date by date", () => {
    const found = groupSeries(
      sundays.map((d) => listing(d)),
      TODAY,
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      key: seriesKey("Sunday Love Feast", "11:30"),
      date: "2026-11-29",
      time: "11:30",
      repeat: { choice: "weekly", until: "2026-12-20", skipped: [] },
      members: sundays.map((d) => `tribe:${d}`),
    });
  });

  it("leaves two listings, other times and other names as they are", () => {
    expect(
      groupSeries([listing("2026-11-29"), listing("2026-12-06")], TODAY),
    ).toHaveLength(2);
    const found = groupSeries(
      [
        ...sundays.map((d) => listing(d)),
        listing("2026-12-27", { time: "18:00" }),
        listing("2026-12-27", { title: "Gita Jayanti" }),
      ],
      TODAY,
    );
    expect(found.map((f) => f.title + (f.repeat ? " (weekly)" : ""))).toEqual(
      expect.arrayContaining([
        "Sunday Love Feast (weekly)",
        "Sunday Love Feast",
        "Gita Jayanti",
      ]),
    );
    expect(found).toHaveLength(3);
  });

  it("counts a date listed twice (plugin and calendar) once", () => {
    const found = groupSeries(
      [
        ...sundays.map((d) => listing(d, { title: "New Year’s Kirtan" })),
        listing(sundays[0], { title: "New Year's Kirtan", key: "ics:1" }),
      ],
      TODAY,
    );
    expect(found).toHaveLength(1);
    expect(found[0].members).toContain("ics:1");
    expect(found[0].repeat?.skipped).toEqual([]);
  });

  it("keeps a followed one going down to its last date", () => {
    const key = seriesKey("Sunday Love Feast", "11:30");
    const found = groupSeries([listing("2026-12-20")], TODAY, new Set([key]));
    expect(found[0]).toMatchObject({
      key,
      date: "2026-12-20",
      repeat: { choice: "none" },
    });
  });

  it("doesn't count passing weeks as a change", () => {
    const a = groupSeries(
      sundays.map((d) => listing(d)),
      TODAY,
    )[0];
    const b = groupSeries(
      sundays.slice(1).map((d) => listing(d)),
      "2026-11-30",
      new Set([a.key!]),
    )[0];
    expect(b.repeat?.source).toBe(a.repeat?.source);
  });
});
