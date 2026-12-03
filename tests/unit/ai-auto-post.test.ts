import { describe, expect, it } from "vitest";
import {
  describeWait,
  festivalsNamed,
  waitReasons,
  waitReasonsFrom,
  weekdayOf,
  type CheckContext,
} from "@/lib/ai-checks";
import {
  applyRules,
  learn,
  lessonsPrompt,
  type ReadOutcome,
} from "@/lib/ai-lessons";
import { autoPostingOn, paused, publishedAsRead } from "@/lib/ai-trust";
import { summariseAutoPosts } from "@/lib/accuracy";
import type { EventInput } from "@/lib/event-form";
import { inboundReply } from "@/lib/inbound-email";
import { toEventInputs } from "@/lib/poster-reader";

const TODAY = "2026-12-01";

const event = (over: Partial<EventInput> = {}): EventInput => ({
  title: "Satsang",
  date: "2026-12-13",
  time: "18:00",
  summary: "",
  repeat: "none",
  until: "",
  ...over,
});

const context = (over: Partial<CheckContext> = {}): CheckContext => ({
  today: TODAY,
  festivals: [],
  lookAlike: false,
  held: [],
  ...over,
});

describe("waitReasons", () => {
  it("passes an event read well", () => {
    // 13 December 2026 is a Sunday.
    expect(waitReasons(event(), { weekday: "Sunday" }, context())).toEqual([]);
    expect(waitReasons(event({ time: "" }), {}, context())).toEqual([]);
  });

  it("holds a date in the past or too far ahead", () => {
    expect(waitReasons(event({ date: "2026-11-30" }), {}, context())).toEqual([
      "past",
    ]);
    expect(waitReasons(event({ date: "2028-03-01" }), {}, context())).toEqual([
      "far",
    ]);
  });

  it("holds a weekday that doesn't match the date", () => {
    expect(waitReasons(event(), { weekday: "Sat" }, context())).toEqual([
      "weekday",
    ]);
    // Not something it can tell from: no weekday written.
    expect(waitReasons(event(), { weekday: "" }, context())).toEqual([]);
  });

  it("holds unusual times, and evening events read as morning", () => {
    expect(waitReasons(event({ time: "03:00" }), {}, context())).toEqual([
      "time",
    ]);
    expect(
      waitReasons(
        event({ title: "Garba night", time: "07:30" }),
        {},
        context(),
      ),
    ).toEqual(["evening"]);
    expect(
      waitReasons(
        event({ title: "Mangla aarti", time: "17:00" }),
        {},
        context(),
      ),
    ).toEqual(["morning"]);
    // A morning aarti in the morning is fine.
    expect(
      waitReasons(
        event({ title: "Mangla aarti", time: "06:30" }),
        {},
        context(),
      ),
    ).toEqual([]);
  });

  it("holds a festival on the wrong day, and passes it on the right one", () => {
    const festivals = [
      { name: "Diwali", starts_on: "2027-10-29", ends_on: "2027-10-29" },
      { name: "Navratri", starts_on: "2027-09-30", ends_on: "2027-10-08" },
      {
        name: "Annakut and New Year",
        starts_on: "2027-10-30",
        ends_on: "2027-10-30",
      },
    ];
    const at = (title: string, date: string) =>
      waitReasons(
        event({ title, date, time: "" }),
        {},
        context({ today: "2027-09-01", festivals }),
      );
    expect(at("Diwali celebrations", "2027-10-29")).toEqual([]);
    expect(at("Deepavali", "2027-11-05")).toEqual(["festival"]);
    // Every night of Navratri fits, and a day either side of a festival.
    expect(at("Navratri Garba", "2027-10-04")).toEqual([]);
    expect(at("Annakut darshan", "2027-10-31")).toEqual([]);
    expect(at("Nutan Varsh", "2027-11-10")).toEqual(["festival"]);
    expect(at("Gujarati New Year", "2027-11-10")).toEqual(["festival"]);
    // 1 January's New Year isn't the Hindu one (found replaying the page
    // reader's reads of 2 December 2026).
    expect(at("New Year's Eve", "2027-12-31")).toEqual([]);
    expect(at("New Year Bhajans", "2028-01-01")).toEqual([]);
    // A festival with no known date near the event can't be checked.
    expect(at("Holi", "2028-03-11")).toEqual([]);
    // Not about a festival.
    expect(at("Satsang", "2027-11-05")).toEqual([]);
  });

  it("matches festivals however they're written", () => {
    const festivals = [
      {
        name: "Maha Shivaratri",
        starts_on: "2027-03-06",
        ends_on: "2027-03-06",
      },
      { name: "Dev Diwali", starts_on: "2027-11-13", ends_on: "2027-11-13" },
      { name: "Diwali", starts_on: "2027-10-29", ends_on: "2027-10-29" },
    ];
    expect(
      festivalsNamed("Shivratri puja", festivals).map((f) => f.name),
    ).toEqual(["Maha Shivaratri"]);
    expect(festivalsNamed("महाशिवरात्रि", festivals).map((f) => f.name)).toEqual(
      ["Maha Shivaratri"],
    );
    expect(festivalsNamed("Dev Diwali", festivals).map((f) => f.name)).toEqual([
      "Dev Diwali",
      "Diwali",
    ]);
    expect(festivalsNamed("દિવાળી", festivals).map((f) => f.name)).toEqual([
      "Diwali",
    ]);
  });

  it("holds look-alikes, cancellations, and kinds the committee takes down", () => {
    expect(waitReasons(event(), {}, context({ lookAlike: true }))).toEqual([
      "lookAlike",
    ]);
    expect(waitReasons(event(), { notice: "cancelled" }, context())).toEqual([
      "notice",
    ]);
    expect(
      waitReasons(event({ summary: "Postponed to next month" }), {}, context()),
    ).toEqual(["notice"]);
    expect(
      waitReasons(
        event({ title: "Ekadashi fast" }),
        {},
        context({ held: ["Ekadashi"] }),
      ),
    ).toEqual(["held"]);
  });

  it("says why in plain words", () => {
    expect(describeWait(["weekday"])).toBe(
      "the weekday on the poster doesn't match the date",
    );
    expect(describeWait(["time", "lookAlike"])).toBe(
      "its time looks unusual and it may already be on your page",
    );
    expect(describeWait([])).toBe("");
    expect(waitReasonsFrom(["time", "nonsense", 3])).toEqual(["time"]);
    expect(waitReasonsFrom(null)).toEqual([]);
  });

  it("reads weekdays however they're written", () => {
    expect(weekdayOf("Sunday")).toBe(0);
    expect(weekdayOf("sat")).toBe(6);
    expect(weekdayOf("Thurs")).toBe(4);
    expect(weekdayOf("x")).toBe(null);
  });
});

describe("learn", () => {
  const read = (over: Partial<EventInput> = {}) => event(over);
  const fixedTime = (title: string): ReadOutcome => ({
    read: read({ title, time: "07:00" }),
    became: read({ title, time: "19:00" }),
  });

  it("turns corrections into lessons for the AI", () => {
    const lessons = learn([
      fixedTime("Sandhya aarti"),
      {
        read: read({ title: "Ekadasi", location_note: "12 Temple Road" }),
        became: read({ title: "Ekadashi", location_note: "Main hall" }),
      },
      // Published as read: nothing to learn.
      { read: read(), became: read() },
    ]);
    expect(lessons.lines).toEqual([
      '"Sandhya aarti": the start time was read as 07:00; the committee changed it to 19:00.',
      '"Ekadasi" was renamed "Ekadashi" by the committee.',
      '"Ekadasi": the place was read as 12 Temple Road; the committee changed it to Main hall.',
    ]);
    expect(lessons.rules).toEqual([]);
    expect(lessonsPrompt(lessons)).toContain(
      "This mandir's committee corrected some of your earlier readings",
    );
    expect(lessonsPrompt(learn([]))).toBe("");
  });

  it("a detail filled in later isn't a lesson; one read wrong is", () => {
    expect(
      learn([
        { read: read({ end_time: "" }), became: read({ end_time: "21:00" }) },
        {
          read: read({ title: "satsang" }),
          became: read({ title: "Satsang" }),
        },
      ]).lines,
    ).toEqual([]);
  });

  it("makes a rule of a correction made three times", () => {
    const lessons = learn([
      fixedTime("Sandhya aarti"),
      fixedTime("Bhajan sandhya"),
      fixedTime("Shayan aarti"),
    ]);
    expect(lessons.rules).toEqual([
      { field: "time", from: "07:00", to: "19:00" },
    ]);
    // It's made on the next read, before any check.
    const { input, applied } = applyRules(
      read({ time: "07:00" }),
      lessons.rules,
    );
    expect(input.time).toBe("19:00");
    expect(applied).toHaveLength(1);
    expect(applyRules(read({ time: "10:00" }), lessons.rules).applied).toEqual(
      [],
    );
    // A date is particular to its event, so never a rule.
    expect(
      learn(
        [1, 2, 3].map(() => ({
          read: read({ date: "2026-12-13" }),
          became: read({ date: "2026-12-14" }),
        })),
      ).rules,
    ).toEqual([]);
  });

  it("holds events like ones taken down twice", () => {
    const lessons = learn([
      { read: read({ title: "Ekadashi fast" }), became: null },
      { read: read({ title: "Ekadashi Fast" }), became: null },
      { read: read({ title: "Youth quiz" }), became: null },
    ]);
    expect(lessons.held).toEqual(["Ekadashi fast"]);
    expect(lessons.lines[0]).toBe(
      'Events like "Ekadashi fast" were taken down by the committee: they don\'t want them listed.',
    );
  });

  it("puts a place right as the committee does", () => {
    const rules = [
      { field: "place" as const, from: "12 Temple Road", to: "Main hall" },
    ];
    expect(
      applyRules(read({ location_note: "12 Temple Road" }), rules).input,
    ).toMatchObject({ location_note: "Main hall", venue_name: "" });
  });
});

describe("paused", () => {
  const ok = { wrong: false, at: null };
  const bad = { wrong: true, at: "2026-12-01T10:00:00Z" };
  it("goes back to checking first after 2 wrong of the last 5", () => {
    expect(paused([ok, bad, ok, ok, ok], [])).toBe(false);
    expect(paused([ok, bad, ok, bad, ok], [])).toBe(true);
    // Older ones don't count.
    expect(paused([ok, ok, ok, ok, ok, bad, bad], [])).toBe(false);
  });

  it("posts again once 5 in a row are published as read", () => {
    const asRead = { asRead: true };
    expect(paused([bad, bad], [asRead, asRead, asRead, asRead])).toBe(true);
    expect(paused([bad, bad], [asRead, asRead, asRead, asRead, asRead])).toBe(
      false,
    );
    expect(
      paused(
        [bad, bad],
        [asRead, asRead, { asRead: false }, asRead, asRead, asRead],
      ),
    ).toBe(true);
  });

  it("compares the details that matter most", () => {
    expect(
      publishedAsRead(
        { title: "Satsang", date: "2026-12-13", time: "18:00" },
        { title: "satsang ", date: "2026-12-13", time: "18:00", summary: "x" },
      ),
    ).toBe(true);
    expect(
      publishedAsRead(
        { title: "Satsang", date: "2026-12-13", time: "18:00" },
        { title: "Satsang", date: "2026-12-13", time: "19:00" },
      ),
    ).toBe(false);
    expect(publishedAsRead(null, {})).toBe(false);
  });

  it("is on unless switched off", () => {
    expect(autoPostingOn({})).toBe(true);
    expect(autoPostingOn({ AI_AUTO_POST: "off" })).toBe(false);
    expect(autoPostingOn({ AI_AUTO_POST: "on" })).toBe(true);
  });
});

describe("summariseAutoPosts", () => {
  it("counts what was posted, what people did to it, and why others waited", () => {
    expect(
      summariseAutoPosts(
        [
          { eventId: "e1", autoPublishedAt: "2026-12-01", waitReasons: [] },
          { eventId: "e2", autoPublishedAt: "2026-12-01", waitReasons: [] },
          {
            eventId: "e3",
            autoPublishedAt: "2026-12-01",
            waitReasons: [],
            // A website's copy a poster agreed with (decision 0039).
            confirmedBy: "email",
          },
          {
            eventId: null,
            autoPublishedAt: null,
            waitReasons: ["time", "weekday"],
          },
          { eventId: null, autoPublishedAt: null, waitReasons: ["time"] },
          // Not read by AI, or not checked: not counted.
          { eventId: null, autoPublishedAt: null, waitReasons: [] },
        ],
        [
          { eventId: "e2", changed: ["time"], added: [], outcome: null },
          { eventId: "e3", changed: [], added: [], outcome: "removed" },
        ],
      ),
    ).toEqual({
      posted: 3,
      corrected: 1,
      takenDown: 1,
      waited: 2,
      agreed: 1,
      reasons: { time: 2, weekday: 1 },
    });
  });
});

describe("toEventInputs", () => {
  it("keeps the weekday written and any notice, only when there are any", () => {
    const [a, b] = toEventInputs(
      {
        events: [
          {
            title: "Satsang",
            date: "2026-12-13",
            time: "18:00",
            summary: "",
            kind: "satsang",
            weekday: "Sunday",
            notice: "on",
          },
          {
            title: "Havan",
            date: "2026-12-14",
            time: "",
            summary: "",
            kind: "other",
            weekday: "",
            notice: "cancelled",
          },
        ],
      },
      TODAY,
    );
    expect(a.notes).toEqual({ weekday: "Sunday" });
    expect(b.notes).toEqual({ notice: "cancelled" });
    const [c] = toEventInputs(
      {
        events: [
          {
            title: "Aarti",
            date: "2026-12-14",
            time: "19:00",
            summary: "",
            kind: "aarti",
            weekday: "",
            notice: "on",
          },
        ],
      },
      TODAY,
    );
    expect(c).not.toHaveProperty("notes");
  });
});

describe("inboundReply", () => {
  const base = {
    subject: "Fwd: Diwali",
    mandir: { slug: "ram-mandir", name: "Ram Mandir" },
    domain: "in.toran.uk",
    siteUrl: "https://toran.uk",
  };
  it("says what went on the page, and what waits", () => {
    const email = inboundReply({
      ...base,
      outcome: "read",
      posted: [event({ title: "Satsang" })],
      events: [event({ title: "Garba night", time: "07:30" })],
    });
    expect(email.text).toContain("Toran put 1 event on your page");
    expect(email.text).toContain(
      "Check what Toran posted: https://toran.uk/manage/ram-mandir#posted",
    );
    expect(email.text).toContain("1 waits for you to check:");
    expect(email.text).toContain("- Garba night, 2026-12-13 07:30");
  });

  it("is as before when nothing went on the page", () => {
    const email = inboundReply({
      ...base,
      outcome: "read",
      events: [event()],
    });
    expect(email.text).toContain("Toran found 1 event");
    expect(email.text).not.toContain("Toran put");
  });
});
