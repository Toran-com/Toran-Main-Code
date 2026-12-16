import { describe, expect, it } from "vitest";
import { looksWrong } from "@/lib/website-connect";
import type { FoundEvent } from "@/lib/website-events";
import {
  fingerprint,
  inputFrom,
  isOwnPlace,
  MAX_WRITES,
  planSync,
  sourceKey,
  type Mapping,
  type SyncedEvent,
} from "@/lib/website-sync";

const TODAY = "2026-11-26";

const found = (over: Partial<FoundEvent> = {}): FoundEvent => ({
  title: "Bhajan Sandhya",
  date: "2026-12-05",
  time: "19:00",
  summary: "",
  link: "https://mandir.example/events/bhajan",
  kind: "bhajan",
  key: "ics:bhajan",
  ...over,
});

const event = (over: Partial<SyncedEvent> = {}): SyncedEvent => ({
  id: "e1",
  status: "published",
  updatedAt: "2026-11-20T02:45:00Z",
  firstDate: "2026-12-05",
  lastDate: "2026-12-05",
  title: "Bhajan Sandhya",
  time: "19:00",
  ...over,
});

const mapping = (f: FoundEvent, over: Partial<Mapping> = {}): Mapping => ({
  key: sourceKey(f),
  eventId: "e1",
  fingerprint: fingerprint(f),
  appliedAt: "2026-11-20T02:45:00Z",
  missing: 0,
  cancelledBySync: false,
  ...over,
});

const plan = (
  args: Partial<Parameters<typeof planSync>[0]> & { found: FoundEvent[] },
) =>
  planSync({
    mappings: [],
    events: new Map(),
    match: () => null,
    autoPublish: true,
    suspicious: false,
    today: TODAY,
    ...args,
  }).map((a) => a.type);

describe("planSync: new events", () => {
  it("adds a new event, or queues it to be checked", () => {
    expect(plan({ found: [found()] })).toEqual(["create"]);
    expect(plan({ found: [found()], autoPublish: false })).toEqual(["queue"]);
  });

  it("puts on what an earlier website check left waiting, rather than skip it", () => {
    const f = found();
    const waiting = (fromWebsite: boolean) => () => ({
      id: "claim-1",
      kind: "queue" as const,
      fromWebsite,
    });
    const actions = planSync({
      found: [f],
      mappings: [],
      events: new Map(),
      match: waiting(true),
      autoPublish: true,
      suspicious: false,
      today: TODAY,
    });
    expect(actions).toEqual([
      { type: "take", key: sourceKey(f), found: f, claimId: "claim-1" },
    ]);
    // A poster or message waiting for a person stays theirs to decide,
    expect(plan({ found: [f], match: waiting(false) })).toEqual([]);
    // and nothing is put on for a committee checking each one first.
    expect(
      plan({ found: [f], match: waiting(true), autoPublish: false }),
    ).toEqual([]);
  });

  it("puts on a website's event the AI holds a copy of, as the website gives it", () => {
    const f = found();
    const actions = planSync({
      found: [f],
      mappings: [],
      events: new Map(),
      match: () => ({
        id: "claim-ai",
        kind: "queue" as const,
        fromWebsite: true,
        machine: true,
      }),
      autoPublish: true,
      suspicious: false,
      today: TODAY,
    });
    expect(actions).toEqual([
      {
        type: "take",
        key: sourceKey(f),
        found: f,
        claimId: "claim-ai",
        machine: true,
      },
    ]);
  });

  it("takes over the committee's own copy instead of adding another", () => {
    const f = found();
    const actions = planSync({
      found: [f],
      mappings: [],
      events: new Map([["c1", event({ id: "c1" })]]),
      match: () => ({ id: "c1", kind: "event" }),
      autoPublish: true,
      suspicious: false,
      today: TODAY,
    });
    expect(actions).toEqual([
      {
        type: "adopt",
        key: sourceKey(f),
        found: f,
        eventId: "c1",
        clean: true,
      },
    ]);
  });

  it("counts a taken-over event as clean only if it says what the website says", () => {
    const actions = planSync({
      found: [found({ time: "19:30" })],
      mappings: [],
      events: new Map([["c1", event({ id: "c1" })]]),
      match: () => ({ id: "c1", kind: "event" }),
      autoPublish: false,
      suspicious: false,
      today: TODAY,
    });
    expect(actions[0]).toMatchObject({ type: "adopt", clean: false });
  });

  it("leaves one already waiting to be checked", () => {
    expect(
      plan({ found: [found()], match: () => ({ id: "q1", kind: "queue" }) }),
    ).toEqual([]);
  });

  it("takes one event listed twice once", () => {
    expect(plan({ found: [found(), found()] })).toEqual(["create"]);
  });
});

describe("planSync: following the website", () => {
  it("changes the event when the website does, and not otherwise", () => {
    const f = found();
    const events = new Map([["e1", event()]]);
    expect(plan({ found: [f], mappings: [mapping(f)], events })).toEqual([
      "seen",
    ]);
    expect(
      plan({
        found: [found({ time: "19:30" })],
        mappings: [mapping(f)],
        events,
      }),
    ).toEqual(["update"]);
  });

  it("follows a renamed event by its id, not its name", () => {
    const f = found();
    expect(
      plan({
        found: [found({ title: "Bhajan Sandhya with Kirtan" })],
        mappings: [mapping(f)],
        events: new Map([["e1", event()]]),
      }),
    ).toEqual(["update"]);
  });

  it("leaves an event the committee has changed since", () => {
    const f = found();
    expect(
      plan({
        found: [found({ time: "19:30" })],
        mappings: [mapping(f)],
        events: new Map([["e1", event({ updatedAt: "2026-11-21T10:00:00Z" })]]),
      }),
    ).toEqual(["committee"]);
  });

  it("cancels one gone from the website only on the second read in a row", () => {
    const f = found();
    const events = new Map([["e1", event()]]);
    expect(plan({ found: [], mappings: [mapping(f)], events })).toEqual([
      "missing",
    ]);
    expect(
      plan({ found: [], mappings: [mapping(f, { missing: 1 })], events }),
    ).toEqual(["cancel"]);
  });

  it("cancels nothing on a read that looks wrong, or that the committee changed", () => {
    const f = found();
    expect(
      plan({
        found: [],
        mappings: [mapping(f, { missing: 1 })],
        events: new Map([["e1", event()]]),
        suspicious: true,
      }),
    ).toEqual([]);
    expect(
      plan({
        found: [],
        mappings: [mapping(f, { missing: 1 })],
        events: new Map([["e1", event({ updatedAt: "2026-11-25T09:00:00Z" })]]),
      }),
    ).toEqual([]);
  });

  it("leaves events that have been and gone", () => {
    const f = found();
    expect(
      plan({
        found: [],
        mappings: [mapping(f, { missing: 1 })],
        events: new Map([
          ["e1", event({ firstDate: "2026-11-20", lastDate: "2026-11-20" })],
        ]),
      }),
    ).toEqual([]);
  });

  it("brings back one it cancelled when the website lists it again", () => {
    const f = found();
    const actions = planSync({
      found: [f],
      mappings: [mapping(f, { missing: 2, cancelledBySync: true })],
      events: new Map([["e1", event({ status: "cancelled" })]]),
      match: () => null,
      autoPublish: false,
      suspicious: false,
      today: TODAY,
    });
    expect(actions[0]).toMatchObject({ type: "update", restore: true });
  });

  it("doesn't add back one the committee took off, but does one Toran took off", () => {
    const f = found();
    const removed = (updatedAt: string) =>
      plan({
        found: [f],
        mappings: [mapping(f)],
        events: new Map([["e1", event({ status: "removed", updatedAt })]]),
      });
    expect(removed("2026-11-21T10:00:00Z")).toEqual(["committee"]);
    expect(removed("2026-11-20T02:45:00Z")).toEqual(["create"]);
  });

  it("doesn't bring back one the committee cancelled", () => {
    const f = found();
    expect(
      plan({
        found: [f],
        mappings: [mapping(f)],
        events: new Map([
          [
            "e1",
            event({ status: "cancelled", updatedAt: "2026-11-21T10:00:00Z" }),
          ],
        ]),
      }),
    ).toEqual(["committee"]);
  });

  it("renews a repeating event before its year runs out", () => {
    const f = found({
      repeat: {
        choice: "weekly",
        first: "2026-11-28",
        until: "",
        skipped: [],
        source: "2026-01-03|FREQ=WEEKLY;BYDAY=SA",
      },
      date: "2026-11-28",
    });
    expect(
      plan({
        found: [f],
        mappings: [mapping(f)],
        events: new Map([["e1", event({ lastDate: "2026-12-20" })]]),
      }),
    ).toEqual(["update"]);
    expect(
      plan({
        found: [f],
        mappings: [mapping(f)],
        events: new Map([["e1", event({ lastDate: "2027-11-20" })]]),
      }),
    ).toEqual(["seen"]);
  });

  it("makes no more than so many changes in one read, cancellations first", () => {
    const many = Array.from({ length: MAX_WRITES + 5 }, (_, i) =>
      found({
        key: `ics:${i}`,
        title: `Programme ${i}`,
        date: `2027-01-${String((i % 28) + 1).padStart(2, "0")}`,
      }),
    );
    const gone = found({ key: "ics:gone" });
    const types = plan({
      found: many,
      mappings: [mapping(gone, { missing: 1 })],
      events: new Map([["e1", event()]]),
    });
    expect(types.filter((t) => t !== "seen")).toHaveLength(MAX_WRITES);
    expect(types[types.length - 1]).toBe("cancel");
  });
});

describe("planSync: copies and new ids", () => {
  it("takes one event a website lists twice (plugin and calendar) once", () => {
    expect(
      plan({
        found: [
          found({ key: "tribe:28949", title: "New Year’s Eve Celebration" }),
          found({
            key: "ics:28949-1@site",
            title: "New Year's Eve Celebration",
          }),
        ],
      }),
    ).toEqual(["create"]);
  });

  it("keeps following the copy it already follows, whatever order they come in", () => {
    const followed = found({ key: "tribe:1" });
    expect(
      plan({
        found: [found({ key: "ics:1@site" }), followed],
        mappings: [mapping(followed)],
        events: new Map([["e1", event()]]),
      }),
    ).toEqual(["seen"]);
  });

  it("follows an event whose id the website changed, instead of cancelling it", () => {
    const before = found({ key: "tribe:1" });
    const actions = planSync({
      found: [found({ key: "tribe:9001" })],
      mappings: [mapping(before, { missing: 1 })],
      events: new Map([["e1", event()]]),
      match: () => ({ id: "e1", kind: "event" }),
      autoPublish: true,
      suspicious: false,
      today: TODAY,
    });
    expect(actions).toEqual([
      expect.objectContaining({
        type: "rekey",
        from: "tribe:1",
        key: "tribe:9001",
        eventId: "e1",
        // Only its id changed: nothing to rewrite.
        changed: false,
      }),
    ]);
  });
});

describe("planSync: an event listed date by date", () => {
  const weekly = (over: Partial<FoundEvent> = {}) =>
    found({
      key: "series:sunday love feast|11:30",
      title: "Sunday Love Feast",
      time: "11:30",
      date: "2026-11-29",
      repeat: {
        choice: "weekly",
        first: "2026-11-29",
        until: "2026-12-20",
        skipped: [],
        source: "series|FREQ=WEEKLY;BYDAY=SU|2026-12-20",
      },
      members: ["tribe:1", "tribe:2", "tribe:3"],
      ...over,
    });

  it("turns the dates it followed one by one into the one repeating event", () => {
    const one = found({ key: "tribe:1", date: "2026-11-29" });
    const two = found({ key: "tribe:2", date: "2026-12-06" });
    const actions = planSync({
      found: [weekly()],
      mappings: [mapping(one), mapping(two, { eventId: "e2" })],
      events: new Map([
        ["e1", event({ firstDate: "2026-11-29", lastDate: "2026-11-29" })],
        [
          "e2",
          event({ id: "e2", firstDate: "2026-12-06", lastDate: "2026-12-06" }),
        ],
      ]),
      match: () => ({ id: "e1", kind: "event" }),
      autoPublish: true,
      suspicious: false,
      today: TODAY,
    });
    expect(actions).toEqual([
      expect.objectContaining({
        type: "rekey",
        from: "tribe:1",
        eventId: "e1",
        changed: true,
      }),
      { type: "absorb", key: "tribe:2", eventId: "e2", remove: true },
    ]);
  });

  it("keeps a date the committee changed, but stops following it", () => {
    const one = found({ key: "tribe:1" });
    const two = found({ key: "tribe:2" });
    const actions = planSync({
      found: [weekly()],
      mappings: [mapping(one), mapping(two, { eventId: "e2" })],
      events: new Map([
        ["e1", event()],
        ["e2", event({ id: "e2", updatedAt: "2026-11-25T09:00:00Z" })],
      ]),
      match: () => null,
      autoPublish: true,
      suspicious: false,
      today: TODAY,
    });
    expect(actions[1]).toEqual({
      type: "absorb",
      key: "tribe:2",
      eventId: "e2",
      remove: false,
    });
  });

  it("doesn't count the dates as gone from the website", () => {
    const f = weekly();
    expect(
      plan({
        found: [f],
        mappings: [
          mapping(f),
          mapping(found({ key: "tribe:9" }), { eventId: "e9" }),
        ],
        events: new Map([
          ["e1", event()],
          ["e9", event({ id: "e9" })],
        ]),
      }),
    ).toEqual(["seen", "missing"]);
    expect(
      plan({
        found: [weekly({ members: ["tribe:1", "tribe:2", "tribe:9"] })],
        mappings: [
          mapping(f),
          mapping(found({ key: "tribe:9" }), { eventId: "e9" }),
        ],
        events: new Map([
          ["e1", event()],
          ["e9", event({ id: "e9" })],
        ]),
      }),
    ).toEqual(["seen"]);
  });

  it("takes one repeating event in a calendar and listed date by date once", () => {
    expect(
      plan({
        found: [
          weekly(),
          weekly({ key: "ics:lovefeast@site", members: undefined }),
        ],
      }),
    ).toEqual(["create"]);
  });
});

describe("isOwnPlace", () => {
  const own = { name: "Bhaktivedanta Manor (ISKCON)", postcode: "WD25 8EZ" };
  it("leaves out the mandir's own address, not somewhere else", () => {
    expect(
      isOwnPlace("Bhaktivedanta Manor, Hilfield Lane, Watford, WD258EZ", own),
    ).toBe(true);
    expect(isOwnPlace("Hilfield Lane, WD25 8EZ", own)).toBe(true);
    expect(isOwnPlace("Bhaktivedanta Manor", own)).toBe(true);
    expect(isOwnPlace("Watford Colosseum, WD17 3JN", own)).toBe(false);
    expect(isOwnPlace("Sri Krishna Haveli", own)).toBe(false);
    expect(
      inputFrom(found({ location: "Bhaktivedanta Manor, Watford" }), own)
        .location_note,
    ).toBe("");
  });
});

describe("sourceKey and fingerprint", () => {
  it("uses the website's own id, or the name and date", () => {
    expect(sourceKey(found())).toBe("ics:bhajan");
    expect(sourceKey(found({ key: undefined }))).toBe(
      "t:bhajan sandhya|2026-12-05",
    );
  });

  it("counts a repeating event by its rule, not its next date", () => {
    const repeat = {
      choice: "weekly",
      first: "2026-11-28",
      until: "",
      skipped: [],
      source: "2026-01-03|FREQ=WEEKLY;BYDAY=SA",
    };
    expect(fingerprint(found({ date: "2026-11-28", repeat }))).toBe(
      fingerprint(found({ date: "2026-12-05", repeat })),
    );
  });
});

describe("inputFrom", () => {
  it("fills in the committee form's fields", () => {
    expect(
      inputFrom(
        found({
          endTime: "20:30",
          cost: "Free",
          location: "Main hall",
          repeat: {
            choice: "weekly",
            first: "2026-12-05",
            until: "2027-03-27",
            skipped: [],
            source: "x",
          },
        }),
      ),
    ).toMatchObject({
      end_time: "20:30",
      cost_note: "Free",
      location_note: "Main hall",
      repeat: "weekly",
      until: "2027-03-27",
    });
  });
});

describe("looksWrong", () => {
  it("is a read with far fewer events than last time, or none at all", () => {
    expect(looksWrong("found", 10, 12)).toBe(false);
    expect(looksWrong("found", 3, 12)).toBe(true);
    expect(looksWrong("found", 1, 3)).toBe(false);
    expect(looksWrong("unreachable", 0, 5)).toBe(true);
    expect(looksWrong("none", 0, 0)).toBe(false);
    expect(looksWrong("none", 0, null)).toBe(false);
  });
});
