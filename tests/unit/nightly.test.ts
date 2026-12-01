import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { nightlyStatus } from "@/lib/attention";
import type { Database } from "@/lib/database.types";
import { discardPastQueue, isCronRequest, runNightly } from "@/lib/nightly";
import { PAST_QUEUE_NOTE } from "@/lib/queue-dates";
import type { CheckResult } from "@/lib/website-check";

// A stand-in for the database: every query method returns the same
// builder, and awaiting it gives what that table would.
function fakeDb(
  mandirs: { id: string; website: string }[],
  calendars: {
    mandir_id: string;
    url: string;
    mandir: { website: string | null; status: string };
  }[] = [],
) {
  const written: { table: string; op: string; value: unknown }[] = [];
  const answer = (table: string, op: string) => {
    if (op === "insert" && table === "sources") return { data: { id: "src" } };
    if (op === "select" && table === "mandirs") return { data: mandirs };
    if (op === "select" && table === "mandir_calendars") {
      return { data: calendars };
    }
    if (op === "select" && table === "sources") return { data: null };
    if (op === "select") return { data: [] };
    return { data: null, error: null };
  };
  const from = (table: string) => {
    let op = "select";
    const builder: Record<string, unknown> = {};
    for (const name of [
      "select",
      "not",
      "neq",
      "eq",
      "gte",
      "in",
      "or",
      "limit",
      "order",
    ])
      builder[name] = () => builder;
    builder.insert = (value: unknown) => {
      op = "insert";
      written.push({ table, op, value });
      return builder;
    };
    builder.update = (value: unknown) => {
      op = "update";
      written.push({ table, op, value });
      return builder;
    };
    builder.single = builder.maybeSingle = () =>
      Promise.resolve(answer(table, op));
    builder.then = (resolve: (v: unknown) => unknown) =>
      resolve(answer(table, op));
    return builder;
  };
  const rpc = (name: string) =>
    Promise.resolve(
      name === "run_retention"
        ? { data: { invites: 2, approved_claims: 0 }, error: null }
        : { data: null, error: { message: "no" } },
    );
  return {
    db: { from, rpc } as unknown as SupabaseClient<Database>,
    written,
  };
}

const found = (n: number): CheckResult => ({
  outcome: n ? "found" : "none",
  events: Array.from({ length: n }, (_, i) => ({
    title: `Event ${i}`,
    date: "2030-01-0" + (i + 1),
    time: "",
    summary: "",
    link: "https://example.org",
    kind: "other",
  })),
  documents: [],
  pagesRead: 1,
  texts: [],
  notes: [],
});

describe("runNightly", () => {
  const MANDIRS = ["a", "b", "c", "d"].map((id) => ({
    id,
    website: `https://${id}.example.org`,
  }));

  it("cleans up, checks the websites and records totals", async () => {
    const { db, written } = fakeDb(MANDIRS);
    const checked: string[] = [];
    const summary = await runNightly(
      db,
      async (url) => {
        checked.push(url);
        return found(url.startsWith("https://a.") ? 2 : 0);
      },
      () => 0,
    );
    expect(checked.sort()).toEqual(MANDIRS.map((m) => m.website));
    expect(summary).toEqual({
      retention: { invites: 2, approved_claims: 0 },
      pastQueue: 0,
      aarti: 0,
      calendars: { checked: 0, added: 0, failed: 0 },
      websites: { checked: 4, added: 2, failed: 0 },
    });
    expect(written.filter((w) => w.table === "job_runs")).toEqual([
      { table: "job_runs", op: "insert", value: { job: "nightly", summary } },
    ]);
  });

  it("stops starting new checks when time's up", async () => {
    const { db } = fakeDb(MANDIRS);
    let clock = 0;
    const summary = await runNightly(
      db,
      async () => {
        await Promise.resolve();
        clock += 30_000;
        return found(0);
      },
      () => clock,
    );
    // Three start at once; none start after the first finishes late.
    expect(summary.websites.checked).toBe(3);
  });
});

describe("runNightly with mandirs' own calendars", () => {
  it("reads every calendar first, without showing its address", async () => {
    const secret =
      "https://calendar.google.com/calendar/ical/x%40group.calendar.google.com/private-abc/basic.ics";
    const { db, written } = fakeDb(
      [],
      [
        {
          mandir_id: "m1",
          url: secret,
          mandir: { website: "https://m1.example.org", status: "claimed" },
        },
      ],
    );
    const read: string[] = [];
    const summary = await runNightly(
      db,
      async () => found(0),
      () => 0,
      async (url) => {
        read.push(url);
        const result = found(2);
        // The first has no link of its own: calendars give their own
        // address instead.
        result.events[0].link = secret;
        return result;
      },
    );
    expect(read).toEqual([secret]);
    expect(summary.calendars).toEqual({ checked: 1, added: 2, failed: 0 });
    const claims = written.find((w) => w.table === "event_claims")!.value as {
      proposed: { link: string };
    }[];
    expect(claims.map((c) => c.proposed.link)).toEqual([
      "https://m1.example.org",
      "https://example.org",
    ]);
    expect(JSON.stringify(written)).not.toContain("private-abc");
    expect(
      written.find((w) => w.table === "mandir_calendars")?.value,
    ).toMatchObject({ last_outcome: "found", last_found: 2, last_added: 2 });
  });
});

describe("isCronRequest", () => {
  it("needs the exact secret, and a secret to be set", () => {
    expect(isCronRequest("Bearer s3cret-value", "s3cret-value")).toBe(true);
    expect(isCronRequest("Bearer wrong-value", "s3cret-value")).toBe(false);
    expect(isCronRequest("s3cret-value", "s3cret-value")).toBe(false);
    expect(isCronRequest(null, "s3cret-value")).toBe(false);
    expect(isCronRequest("Bearer ", "")).toBe(false);
    expect(isCronRequest("Bearer undefined", undefined)).toBe(false);
  });
});

describe("nightlyStatus", () => {
  const now = new Date("2026-10-20T09:00:00Z");
  it("says when the job never ran, ran lately, or has stopped", () => {
    expect(nightlyStatus(null, now)).toEqual({ state: "never" });
    expect(
      nightlyStatus(
        {
          ran_at: "2026-10-20T02:15:00Z",
          summary: {
            retention: { invites: 1, daily_counts: 2 },
            websites: { checked: 12, added: 1, failed: 0 },
          },
        },
        now,
      ),
    ).toEqual({
      state: "ok",
      ranAt: "2026-10-20T02:15:00Z",
      text: "checked 12 websites, 1 new event to the review queue, 3 old records deleted",
    });
    expect(
      nightlyStatus(
        {
          ran_at: "2026-10-18T02:15:00Z",
          summary: { retention: null, websites: { failed: 2 } },
        },
        now,
      ),
    ).toMatchObject({
      state: "late",
      text: "checked 0 websites, 2 couldn't be saved, 0 new events to the review queue, the clean-up failed",
    });
  });
});

describe("discardPastQueue", () => {
  it("discards waiting items whose dates have all passed", async () => {
    const poster = (date: string, repeat = "", until = "") => ({
      title: "Aarti",
      date,
      time: "19:00",
      summary: "",
      repeat,
      until,
      from: "whatsapp",
      link: "",
    });
    const claims = [
      { id: "past", proposed: poster("2026-11-01") },
      { id: "today", proposed: poster("2026-11-09") },
      { id: "weekly", proposed: poster("2026-01-04", "weekly") },
      { id: "ended", proposed: poster("2026-01-04", "weekly", "2026-10-31") },
      { id: "not-a-poster", proposed: { field: "time" } },
    ];
    const updates: { value: unknown; ids: unknown }[] = [];
    const db = {
      from: () => {
        let value: unknown = null;
        const builder: Record<string, unknown> = {
          select: () => builder,
          eq: () => builder,
          limit: () => Promise.resolve({ data: claims }),
          update: (v: unknown) => {
            value = v;
            return builder;
          },
          in: (_column: string, ids: unknown) => {
            updates.push({ value, ids });
            return builder;
          },
          then: (resolve: (v: unknown) => unknown) => resolve({ error: null }),
        };
        return builder;
      },
    } as unknown as SupabaseClient<Database>;

    expect(await discardPastQueue(db, "2026-11-09")).toBe(2);
    expect(updates).toEqual([
      {
        value: expect.objectContaining({
          status: "rejected",
          note: PAST_QUEUE_NOTE,
        }),
        ids: ["past", "ended"],
      },
    ]);
  });
});
