import { describe, expect, it } from "vitest";
import {
  agreedLine,
  agreeing,
  disagreements,
  sameName,
  settledByAgreement,
  type Version,
} from "@/lib/agreement";
import { withDuplicates } from "@/lib/review-queue";
import type { Poster } from "@/lib/posters";

const waiting = (over: Partial<Version> = {}): Version => ({
  kind: "queue",
  id: "q1",
  title: "Annakut darshan",
  date: "2027-10-30",
  time: "11:00",
  from: "website",
  pending: true,
  discarded: false,
  reasons: [],
  ...over,
});

const listed = (over: Partial<Version> = {}): Version => ({
  kind: "event",
  id: "e1",
  title: "Annakut darshan",
  date: "2027-10-30",
  time: "11:00",
  ...over,
});

const read = {
  title: "Annakoot Darshan",
  date: "2027-10-30",
  time: "11:00",
  from: "email",
};

describe("sameName", () => {
  it("matches the same words however they're spelled, or one name in the other", () => {
    expect(sameName("Annakoot darshan", "Annakut")).toBe(true);
    expect(sameName("Annakut", "Nutan Varsh & Annakut")).toBe(true);
    expect(sameName("દિવાળી", "Diwali")).toBe(true);
  });

  it("doesn't match different events", () => {
    expect(sameName("Mangla aarti", "Shayan aarti")).toBe(false);
    expect(sameName("Hanuman chalisa", "Hanuman jayanti")).toBe(false);
    expect(sameName("Special programme", "Grand celebration")).toBe(false);
  });
});

describe("agreeing", () => {
  it("finds a copy another source is waiting with, at the same day and time", () => {
    expect(agreeing(read, [waiting()]).map((v) => v.id)).toEqual(["q1"]);
    // Both all day.
    expect(
      agreeing({ ...read, time: "" }, [waiting({ time: "" })]),
    ).toHaveLength(1);
  });

  it("needs a different source: a website's events and its pages are one", () => {
    expect(agreeing({ ...read, from: "website" }, [waiting()])).toEqual([]);
  });

  it("needs the same day, the same time and the same name", () => {
    expect(agreeing(read, [waiting({ date: "2027-10-31" })])).toEqual([]);
    expect(agreeing(read, [waiting({ time: "11:30" })])).toEqual([]);
    expect(agreeing(read, [waiting({ time: "" })])).toEqual([]);
    expect(
      agreeing(read, [waiting({ title: "Nutan Varsh and Annakut" })]),
    ).toEqual([]);
  });

  it("only counts what's still waiting", () => {
    expect(agreeing(read, [waiting({ discarded: true })])).toEqual([]);
    expect(agreeing(read, [waiting({ pending: false })])).toEqual([]);
    expect(agreeing(read, [listed()])).toEqual([]);
  });
});

describe("settledByAgreement", () => {
  it("settles the checks about the date and time", () => {
    expect(settledByAgreement([])).toBe(true);
    expect(settledByAgreement(["weekday", "evening", "festival"])).toBe(true);
  });

  it("not anything else", () => {
    for (const r of [
      "past",
      "far",
      "notice",
      "held",
      "lookAlike",
      "disagree",
    ]) {
      expect(settledByAgreement(["weekday", r])).toBe(false);
    }
  });
});

describe("disagreements", () => {
  it("finds the same event a day or two away", () => {
    const found = disagreements({ ...read, date: "2027-10-29" }, [
      listed(),
      waiting({ id: "q2", date: "2027-11-01" }),
    ]);
    expect(found.map((v) => [v.id, v.on])).toEqual([
      ["e1", "date"],
      ["q2", "date"],
    ]);
  });

  it("leaves events further apart, and repeating events, alone", () => {
    expect(disagreements({ ...read, date: "2027-10-20" }, [listed()])).toEqual(
      [],
    );
    expect(
      disagreements({ ...read, date: "2027-10-29" }, [
        listed({ repeats: true }),
      ]),
    ).toEqual([]);
  });

  it("finds the same name at another time on the same day", () => {
    const found = disagreements({ ...read, time: "19:00" }, [listed()]);
    expect(found.map((v) => v.on)).toEqual(["time"]);
  });

  it("is quiet when something named alike agrees on its day", () => {
    // A morning and an evening aarti, both listed.
    expect(
      disagreements({ title: "Aarti", date: "2027-10-30", time: "19:00" }, [
        listed({ id: "a", title: "Aarti", time: "07:00" }),
        listed({ id: "b", title: "Aarti", time: "19:00" }),
      ]),
    ).toEqual([]);
    // All day agrees with any time.
    expect(disagreements({ ...read, time: "" }, [listed()])).toEqual([]);
  });

  it("doesn't call two differently named events on one day versions", () => {
    expect(
      disagreements({ title: "Aarti", date: "2027-10-30", time: "19:00" }, [
        listed({ title: "Mangla aarti", time: "06:00" }),
      ]),
    ).toEqual([]);
  });

  it("ignores what a person discarded, and names an event once", () => {
    expect(
      disagreements({ ...read, date: "2027-10-29" }, [
        waiting({ discarded: true }),
      ]),
    ).toEqual([]);
    expect(
      disagreements({ ...read, date: "2027-10-29" }, [
        listed(),
        listed({ date: "2027-10-31" }),
      ]),
    ).toHaveLength(1);
  });
});

describe("agreedLine", () => {
  it("says which two sources agreed", () => {
    expect(agreedLine("website", "email")).toBe(
      "Your website and an email gave the same date and time.",
    );
    expect(agreedLine("whatsapp", "website")).toBe(
      "A WhatsApp message and your website gave the same date and time.",
    );
    expect(agreedLine(null, "website")).toBe(
      "One source and your website gave the same date and time.",
    );
  });
});

describe("withDuplicates: other versions", () => {
  const poster = (over: Partial<Poster> = {}): Poster => ({
    title: "Annakut",
    date: "2027-10-30",
    time: "11:00",
    summary: "",
    repeat: "none",
    until: "",
    from: "email",
    link: "",
    ...over,
  });

  it("shows the same event on a nearby day beside the item", () => {
    const [item] = withDuplicates(
      [
        { id: "c1", mandirId: "m", poster: poster() },
        {
          id: "c2",
          mandirId: "m",
          poster: poster({ date: "2027-10-31", from: "website" }),
        },
      ],
      new Map([
        [
          "m",
          [
            {
              kind: "event" as const,
              id: "e1",
              title: "Annakut",
              date: "2027-10-29",
              time: "11:00",
              cancelled: false,
            },
          ],
        ],
      ]),
    );
    expect(item.duplicates).toEqual([]);
    expect(item.otherVersions).toEqual([
      {
        kind: "event",
        id: "e1",
        title: "Annakut",
        date: "2027-10-29",
        time: "11:00",
        on: "date",
      },
      {
        kind: "queue",
        id: "c2",
        title: "Annakut",
        date: "2027-10-31",
        time: "11:00",
        on: "date",
        from: "website",
      },
    ]);
  });

  it("doesn't repeat a look-alike already shown", () => {
    const [item] = withDuplicates(
      [{ id: "c1", mandirId: "m", poster: poster({ time: "12:00" }) }],
      new Map([
        [
          "m",
          [
            {
              kind: "event" as const,
              id: "e1",
              title: "Annakut",
              date: "2027-10-30",
              time: "11:00",
              cancelled: false,
            },
          ],
        ],
      ]),
    );
    expect(item.duplicates.map((d) => d.id)).toEqual(["e1"]);
    expect(item.otherVersions).toEqual([]);
  });
});
