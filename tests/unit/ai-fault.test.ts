import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aiFault, stopsReading } from "@/lib/ai-fault";
import { alerts, JOBS, jobHealth, type JobName } from "@/lib/autopilot";
import type { Database } from "@/lib/database.types";
import { readMessage } from "@/lib/poster-reader";
import { runDailyTimes } from "@/lib/daily-times-run";
import { readWebsiteTexts } from "@/lib/website-connect";

// Why the AI couldn't read something, and that Toran says so (decision
// 0051): in December 2026 every read failed for nights in a row, and the
// morning email still counted the pages as read.

const api = (status: number, type: string, message: string) =>
  Anthropic.APIError.generate(
    status,
    { type: "error", error: { type, message } },
    undefined,
    new Headers(),
  );

const CREDIT = api(
  400,
  "invalid_request_error",
  "Your credit balance is too low to access the Anthropic API.",
);

// A database that accepts everything and holds nothing, or the rows given.
function emptyDb(rows: Record<string, unknown[]> = {}) {
  const wrote: { table: string; row: unknown }[] = [];
  const from = (table: string) => {
    const chain: unknown = new Proxy(
      {},
      {
        get(_, name) {
          if (name === "then") {
            return (done: (r: unknown) => void) =>
              done({ data: rows[table] ?? [], error: null, count: 0 });
          }
          if (name === "maybeSingle") {
            return async () => ({ data: null, error: null });
          }
          return (row: unknown) => {
            if (["insert", "update", "upsert"].includes(String(name))) {
              wrote.push({ table, row });
            }
            return chain;
          };
        },
      },
    );
    return chain;
  };
  return { db: { from } as unknown as SupabaseClient<Database>, wrote };
}

beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("aiFault", () => {
  it("tells the account being stopped from a passing problem", () => {
    const kind = (e: unknown) => aiFault(e).kind;
    expect(kind(CREDIT)).toBe("credit");
    expect(kind(api(402, "billing_error", "Payment needed"))).toBe("credit");
    expect(kind(api(401, "authentication_error", "invalid x-api-key"))).toBe(
      "key",
    );
    expect(kind(api(403, "permission_error", "Not allowed"))).toBe("key");
    expect(kind(api(404, "not_found_error", "model: x"))).toBe("model");
    expect(kind(api(429, "rate_limit_error", "Slow down"))).toBe("busy");
    expect(kind(api(529, "overloaded_error", "Overloaded"))).toBe("busy");
    expect(kind(new Anthropic.APIConnectionError({}))).toBe("busy");
    expect(kind(api(400, "invalid_request_error", "Bad schema"))).toBe(
      "request",
    );
    expect(
      kind(
        api(
          400,
          "invalid_request_error",
          "You have reached your specified API usage limits.",
        ),
      ),
    ).toBe("limit");
  });

  it("only stops for what a person has to put right", () => {
    expect(stopsReading(aiFault(CREDIT))).toBe(true);
    expect(stopsReading(aiFault(api(529, "overloaded_error", "x")))).toBe(
      false,
    );
    expect(stopsReading(undefined)).toBe(false);
  });

  it("comes back with a failed read", async () => {
    const client = {
      beta: { messages: { create: () => Promise.reject(CREDIT) } },
    } as unknown as Pick<Anthropic, "beta">;
    const read = await readMessage(
      "Aarti on Sunday",
      { mandir: "Test", today: "2026-12-21" },
      client,
    );
    expect(read).toMatchObject({
      ok: false,
      error: "failed",
      fault: { kind: "credit" },
    });
  });
});

const env = { ANTHROPIC_API_KEY: "test" };
const mandir = { id: "m1", slug: "m", name: "Mandir", town: "Leicester" };
const pages = ["a", "b", "c"].map((p) => ({
  url: `https://x.org/${p}`,
  words: "Diwali, 1 November",
  hash: p,
}));

describe("the night's reading", () => {
  it("doesn't count a failed read as read, and stops when the account has", async () => {
    const read = vi.fn(async () => ({
      ok: false as const,
      error: "failed" as const,
      fault: aiFault(CREDIT),
    }));
    const { db, wrote } = emptyDb();
    const result = await readWebsiteTexts(
      db,
      mandir,
      pages,
      { left: 1000 },
      { read, env },
    );
    expect(result).toMatchObject({
      read: 0,
      unread: 1,
      fault: { kind: "credit" },
    });
    expect(read).toHaveBeenCalledTimes(1);
    // Not marked as read, so it's read when the account works again.
    expect(wrote.filter((w) => w.table === "website_reads")).toEqual([]);
  });

  it("goes on past a page the AI couldn't make out", async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: "failed" })
      .mockResolvedValue({ ok: true, events: [] });
    const result = await readWebsiteTexts(
      emptyDb().db,
      mandir,
      pages,
      { left: 1000 },
      { read, env },
    );
    expect(result).toMatchObject({ read: 2, unread: 1 });
  });

  it("stops looking for daily times too, and keeps mandirs' places in line", async () => {
    const site = (id: string) => ({
      ...mandir,
      id,
      website: "https://x.org",
      opening_hours: null,
      aarti_times: null,
      times_from: null,
      times_hash: null,
    });
    const { db, wrote } = emptyDb({ mandirs: [site("m1"), site("m2")] });
    const tally = await runDailyTimes(db, {
      env,
      fetchPages: async () => [
        { url: "https://x.org", words: "Darshan 7:30am to 12:30pm daily" },
      ],
      read: async () => ({
        ok: false,
        error: "failed",
        fault: aiFault(CREDIT),
      }),
    });
    expect(tally).toMatchObject({
      sites: 1,
      failed: 1,
      fault: { kind: "credit" },
    });
    expect(wrote.filter((w) => w.table === "mandirs")).toEqual([]);
    expect(wrote.some((w) => w.table === "job_runs")).toBe(true);
  });
});

describe("the morning report", () => {
  const now = new Date("2026-12-21T09:00:00Z");
  const health = (name: JobName, summary: unknown) =>
    jobHealth(
      JOBS.find((j) => j.name === name)!,
      { ran_at: "2026-12-21T04:00:00Z", summary },
      { connections: 3, mayFill: 5 },
      now,
    );
  const spend = { spentPence: 338, capPence: 1000 };

  it("says once, first and plainly that the account needs credit", () => {
    const fault = aiFault(CREDIT);
    const list = alerts(
      [
        health("websites", { sites: 40, failed: 1, unread: 1, fault }),
        health("times", { sites: 1, failed: 1, fault }),
      ],
      [],
      spend,
      now,
    );
    expect(list.map((a) => a.key)).toEqual(["ai-stopped", "websites:failed"]);
    expect(list[0].text).toBe(
      "AI reading has stopped: the Anthropic account is out of credit. Add credit at platform.claude.com, under Billing. Until then, no new posters, pages or daily times are read.",
    );
  });

  it("says when most reads failed for another reason, not one odd page", () => {
    const fault = aiFault(api(400, "invalid_request_error", "Bad schema"));
    expect(
      health("websites", { sites: 40, unread: 8, pagesRead: 2, fault })
        .warnings,
    ).toMatchObject([
      {
        code: "failed-ai",
        text: expect.stringContaining("couldn't read 8 of the 10"),
      },
    ]);
    expect(
      health("websites", { sites: 40, unread: 1, pagesRead: 9, fault })
        .warnings,
    ).toEqual([]);
  });
});
