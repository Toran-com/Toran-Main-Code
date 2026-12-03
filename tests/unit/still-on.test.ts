import { describe, expect, it } from "vitest";
import { ASSUMED_MINUTES, stillOn } from "@/lib/whats-on-view";

// What's on leaves off what's over, so "Today" is only what's on now or
// later today.

type E = {
  id: string;
  next_starts_at: string;
  next_ends_at?: string | null;
  then_starts_at?: string | null;
  all_day: boolean;
};

const at = (iso: string): E => ({
  id: iso,
  next_starts_at: iso,
  all_day: false,
});

// 3 December 2026, 14:00 in London (GMT).
const now = new Date("2026-12-03T14:00:00Z");
const ids = (list: E[]) => list.map((e) => e.id);

describe("stillOn", () => {
  it("keeps what's later today and leaves off what's over", () => {
    const later = at("2026-12-03T18:00:00Z");
    const morning = at("2026-12-03T09:00:00Z");
    expect(ids(stillOn([morning, later], now))).toEqual([later.id]);
  });

  it(`takes an event with no end time to last ${ASSUMED_MINUTES} minutes`, () => {
    // Began at 12:31: on until 14:01.
    const on = at("2026-12-03T12:31:00Z");
    // Began at 12:30: over at 14:00.
    const over = at("2026-12-03T12:30:00Z");
    expect(ids(stillOn([on, over], now))).toEqual([on.id]);
  });

  it("keeps an event until the end time it gives", () => {
    const katha = {
      ...at("2026-12-03T10:00:00Z"),
      next_ends_at: "2026-12-03T16:00:00Z",
    };
    const done = {
      ...at("2026-12-03T13:00:00Z"),
      id: "done",
      next_ends_at: "2026-12-03T13:30:00Z",
    };
    expect(ids(stillOn([katha, done], now))).toEqual([katha.id]);
  });

  it("keeps an all-day event all day", () => {
    const today = { ...at("2026-12-03T00:00:00Z"), all_day: true };
    const yesterday = { ...at("2026-12-02T00:00:00Z"), all_day: true };
    expect(ids(stillOn([today, yesterday], now))).toEqual([today.id]);
  });

  it("moves a repeating event that's over to its next date", () => {
    const weekly = {
      ...at("2026-12-03T09:00:00Z"),
      id: "havan",
      next_ends_at: "2026-12-03T10:00:00Z",
      then_starts_at: "2026-12-10T09:00:00Z",
    };
    const tonight = at("2026-12-03T19:00:00Z");
    const [first, second] = stillOn([weekly, tonight], now);
    expect(first.id).toBe(tonight.id);
    expect(second).toMatchObject({
      id: "havan",
      next_starts_at: "2026-12-10T09:00:00Z",
      next_ends_at: "2026-12-10T10:00:00.000Z",
      then_starts_at: null,
    });
  });
});
