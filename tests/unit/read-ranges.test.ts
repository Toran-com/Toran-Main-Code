import { describe, expect, it } from "vitest";
import { waitReasons, type CheckContext } from "@/lib/ai-checks";
import { checkEvent, type EventInput } from "@/lib/event-form";
import { joinRuns, type ReadEvent, toEventInputs } from "@/lib/poster-reader";

const TODAY = "2026-12-03";

const raw = (over: Record<string, unknown> = {}) => ({
  title: "Thirupaavai",
  title_gu: "",
  date: "2026-12-16",
  end_date: "",
  year_written: true,
  time: "06:00",
  summary: "",
  summary_gu: "",
  kind: "other",
  weekday: "",
  notice: "on",
  ...over,
});

const read = (over: Partial<ReadEvent> = {}): ReadEvent => ({
  title: "Navratri garba",
  date: "2027-10-03",
  time: "20:00",
  summary: "",
  repeat: "none",
  until: "",
  ...over,
});

describe("toEventInputs: an event held every day across a range", () => {
  it("is one event, daily to its last day", () => {
    const [e] = toEventInputs(
      { events: [raw({ end_date: "2027-01-13" })] },
      TODAY,
    );
    expect(e).toMatchObject({
      title: "Thirupaavai",
      date: "2026-12-16",
      repeat: "daily",
      until: "2027-01-13",
    });
    // And it's an event Toran can publish, on the day it was read (the
    // real clock would make it a past event once 16 December has gone).
    expect(checkEvent(e as EventInput, new Date(`${TODAY}T12:00:00Z`)).ok).toBe(
      true,
    );
  });

  it("is a one-day event when the last day is missing, before it, or too far", () => {
    for (const end of ["", "2026-12-16", "2026-12-10", "2027-03-30", "soon"]) {
      const [e] = toEventInputs({ events: [raw({ end_date: end })] }, TODAY);
      expect([e.repeat, e.until]).toEqual(["none", ""]);
    }
  });
});

describe("toEventInputs: the year", () => {
  it("notes when the AI worked the year out itself", () => {
    const [guessed, written] = toEventInputs(
      { events: [raw({ year_written: false }), raw({ year_written: true })] },
      TODAY,
    );
    expect(guessed.notes).toEqual({ yearWritten: false });
    expect(written.notes).toBeUndefined();
  });
});

describe("joinRuns", () => {
  it("joins the same event read on three or more days in a row", () => {
    const nights = [3, 4, 5, 6].map((d) => read({ date: `2027-10-0${d}` }));
    expect(joinRuns(nights)).toEqual([
      read({ date: "2027-10-03", repeat: "daily", until: "2027-10-06" }),
    ]);
  });

  it("leaves two days, gaps, and different times or names alone", () => {
    const two = [read({ date: "2027-10-03" }), read({ date: "2027-10-04" })];
    expect(joinRuns(two)).toEqual(two);
    const weekly = [3, 10, 17].map((d) =>
      read({ date: `2027-10-${String(d).padStart(2, "0")}` }),
    );
    expect(joinRuns(weekly)).toEqual(weekly);
    const mixed = [
      read({ date: "2027-10-03" }),
      read({ date: "2027-10-04", time: "19:00" }),
      read({ date: "2027-10-05", title: "Dandiya raas" }),
    ];
    expect(joinRuns(mixed)).toEqual(mixed);
  });

  it("keeps the order they were read in, and other events as they are", () => {
    const events = [
      read({ title: "Diwali", date: "2027-10-29", time: "" }),
      read({ date: "2027-10-03" }),
      read({ date: "2027-10-04" }),
      read({ date: "2027-10-05" }),
      read({ title: "Annakut", date: "2027-10-30", time: "11:00" }),
    ];
    expect(joinRuns(events).map((e) => [e.title, e.date, e.until])).toEqual([
      ["Diwali", "2027-10-29", ""],
      ["Navratri garba", "2027-10-03", "2027-10-05"],
      ["Annakut", "2027-10-30", ""],
    ]);
  });

  it("counts the same day read twice once", () => {
    const events = [3, 3, 4, 5].map((d) => read({ date: `2027-10-0${d}` }));
    expect(joinRuns(events)).toEqual([
      read({ date: "2027-10-03", repeat: "daily", until: "2027-10-05" }),
    ]);
  });
});

describe("waitReasons: no year written, most of a year away", () => {
  const context: CheckContext = {
    today: TODAY,
    festivals: [],
    lookAlike: false,
    held: [],
  };
  const event = (date: string): EventInput => ({
    title: "Diwali fireworks",
    date,
    time: "19:00",
    summary: "",
    repeat: "none",
    until: "",
  });

  it("waits: last month's Diwali, read as next year's", () => {
    expect(
      waitReasons(event("2027-11-07"), { yearWritten: false }, context),
    ).toEqual(["year"]);
  });

  it("doesn't wait when the year was written, or it's soon", () => {
    expect(waitReasons(event("2027-11-07"), {}, context)).toEqual([]);
    expect(
      waitReasons(event("2027-03-21"), { yearWritten: false }, context),
    ).toEqual([]);
  });
});
