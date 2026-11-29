import { describe, expect, it } from "vitest";
import {
  claimChanges,
  followSpeed,
  rightShare,
  summariseAccuracy,
  type ClaimRow,
} from "@/lib/accuracy";
import { changedTime } from "@/lib/website-events";

const read = {
  title: "Navratri Garba",
  date: "2027-10-01",
  time: "19:30",
  summary: "",
  repeat: "none",
  until: "",
  from: "whatsapp",
  link: "",
  kind: "festival",
};

const claim = (over: Partial<ClaimRow> = {}): ClaimRow => ({
  mandirId: "m1",
  status: "accepted",
  read,
  proposed: read,
  eventId: "e1",
  ...over,
});

describe("claimChanges", () => {
  it("tells a wrong detail from a missing one", () => {
    expect(
      claimChanges(read, { ...read, time: "20:00", end_time: "23:00" }),
    ).toEqual({ changed: ["time"], added: ["end"] });
  });

  it("counts nothing when it went live as read", () => {
    expect(claimChanges(read, { ...read })).toEqual({ changed: [], added: [] });
    // No repeat either way, said differently.
    expect(claimChanges(read, { ...read, repeat: "" })).toEqual({
      changed: [],
      added: [],
    });
  });
});

describe("summariseAccuracy", () => {
  it("counts each event read once, by what became of it", () => {
    const a = summariseAccuracy({
      claims: [
        claim(),
        claim({ eventId: "e2", proposed: { ...read, date: "2027-10-02" } }),
        claim({ status: "rejected", eventId: null }),
        claim({ status: "pending", eventId: null }),
        claim({ status: "superseded" }),
        claim({ read: null, eventId: "e3" }),
      ],
      autoEvents: [
        { id: "w1", mandirId: "m2" },
        { id: "w2", mandirId: "m2" },
        { id: "w3", mandirId: "m2" },
      ],
      corrections: [
        { eventId: "w2", changed: ["time"], added: [], outcome: null },
        { eventId: "w3", changed: [], added: [], outcome: "removed" },
        // A detail filled in isn't held against it.
        { eventId: "w1", changed: [], added: ["end"], outcome: null },
      ],
    });
    expect(a.bySource.posters).toMatchObject({
      read: 5,
      asRead: 1,
      corrected: 1,
      turnedDown: 1,
      waiting: 1,
      unknown: 1,
    });
    expect(a.bySource["website-auto"]).toMatchObject({
      read: 3,
      asRead: 1,
      corrected: 1,
      turnedDown: 1,
    });
    expect(a.details.date.changed).toBe(1);
    expect(a.details.time.changed).toBe(1);
    expect(a.details.end.added).toBe(1);
    expect(a.byMandir.get("m2")?.read).toBe(3);
    expect(rightShare(a.total)).toBeCloseTo(2 / 6);
  });

  it("counts a correction made after it went live", () => {
    const a = summariseAccuracy({
      claims: [claim({ read: { ...read, from: "website" } })],
      autoEvents: [],
      corrections: [
        { eventId: "e1", changed: ["place"], added: [], outcome: null },
      ],
    });
    expect(a.bySource["website-checked"]).toMatchObject({ corrected: 1 });
    expect(a.details.place.changed).toBe(1);
  });

  it("has no share until something is decided", () => {
    expect(
      rightShare(
        summariseAccuracy({ claims: [], autoEvents: [], corrections: [] })
          .total,
      ),
    ).toBe(null);
  });
});

describe("followSpeed", () => {
  it("gives the middle wait and the wait nine in ten were within", () => {
    const seen = "2026-11-29T02:45:00Z";
    const at = (h: number) =>
      new Date(Date.parse(seen) - h * 3_600_000).toISOString();
    const s = followSpeed([
      ...[2, 5, 10, 20].map((h) => ({ changedAt: at(h), seenAt: seen })),
      { changedAt: null, seenAt: seen },
    ]);
    expect(s.timed).toBe(4);
    expect(s.middle).toBe(10);
    expect(s.most).toBe(20);
    expect(followSpeed([]).middle).toBe(null);
  });
});

describe("changedTime", () => {
  it("reads the times websites give for a change", () => {
    expect(changedTime("20261111T155642Z")).toBe("2026-11-11T15:56:42.000Z");
    expect(changedTime("2026-11-11 15:56:42")).toBe("2026-11-11T15:56:42.000Z");
    expect(changedTime("2026-11-11T16:56:42+01:00")).toBe(
      "2026-11-11T15:56:42.000Z",
    );
    expect(changedTime("yesterday")).toBe(undefined);
    expect(changedTime(3)).toBe(undefined);
  });
});
