import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { autoPostingOn, autoPostPaused } from "@/lib/ai-trust";
import { londonDate } from "@/lib/format";
import { reviewPoster } from "@/lib/poster-review";

// Website events waiting in the review queue go on by themselves
// (decision 0046). The nightly website check put events from mandirs'
// websites in the queue for a person, and many are still to come. Once a
// mandir's website is linked with "Put events straight away" on, each
// night those waiting events are published as Toran's own, with the same
// checks as a person pressing Publish: a copy of a listed event is merged
// into it, a possible copy stays for a person, and so does anything the
// checks hold. Posters and messages people sent, and AI reads, aren't
// touched: they wait, or post, by their own rules (decision 0038).
//
// Until 16 December 2026 none of this could work on the live project: the
// database refused every event the night jobs added (decision 0047), and an
// AI read whose checks passed but couldn't be posted was marked "may
// already be on your page". So the AI's reads of mandirs' websites held
// only for that are tried again too, after the website's own events, with
// the same checks: a possible copy of something listed still waits.

type Db = SupabaseClient<Database>;

// At most this many a run, and for at most this long, so the website job
// keeps its time. Items left waiting are tried again the next run, so the
// whole queue is gone through every night.
export const QUEUE_PER_RUN = 300;
export const QUEUE_BUDGET_MS = 90_000;

export type QueueResult = {
  // Published as new events; folded into an event already listed; left
  // waiting for a person (a possible copy, a failed check, or someone else
  // got there); refused by the database, and what it said first: reported
  // every morning, never counted as "left" (decision 0047).
  published: number;
  merged: number;
  left: number;
  failed: number;
  problem?: string;
};

// The waiting items that may go on: from a website check (not an AI read),
// nothing holding them, still to come, at a mandir whose linked website
// publishes straight away.
export function takeable(
  claim: { proposed: unknown; wait_reasons: string[] | null },
  today: string,
): boolean {
  const p = (claim.proposed ?? {}) as Record<string, unknown>;
  return (
    p.from === "website" &&
    p.read !== "machine" &&
    typeof p.date === "string" &&
    p.date >= today &&
    !(claim.wait_reasons ?? []).length
  );
}

// The AI's reads of a mandir's website pages and posters that wait for
// nothing but "may already be on your page", or for nothing at all: tried
// again, as they'd have been posted if the database had let them.
export function retryable(
  claim: { proposed: unknown; wait_reasons: string[] | null },
  today: string,
): boolean {
  const p = (claim.proposed ?? {}) as Record<string, unknown>;
  const reasons = claim.wait_reasons ?? [];
  return (
    p.from === "website" &&
    p.read === "machine" &&
    typeof p.date === "string" &&
    p.date >= today &&
    reasons.every((r) => r === "lookAlike")
  );
}

const DOUBTS = new Set(["maybe", "cancelled", "done", "claimed"]);

export async function publishWaitingWebsiteEvents(
  db: Db,
  {
    now = new Date(),
    max = QUEUE_PER_RUN,
    budgetMs = QUEUE_BUDGET_MS,
    env = process.env,
  }: {
    now?: Date;
    max?: number;
    budgetMs?: number;
    env?: Record<string, string | undefined>;
  } = {},
): Promise<QueueResult> {
  const started = Date.now();
  const result: QueueResult = { published: 0, merged: 0, left: 0, failed: 0 };
  const today = londonDate(now);
  const { data: connections } = await db
    .from("website_connections")
    .select("mandir_id")
    .eq("auto_publish", true);
  const mandirIds = (connections ?? []).map((c) => c.mandir_id);
  if (!mandirIds.length) return result;
  const { data: claims } = await db
    .from("event_claims")
    .select("id, mandir_id, proposed, wait_reasons")
    .eq("status", "pending")
    .in("mandir_id", mandirIds)
    .filter("proposed->>from", "eq", "website")
    .filter("proposed->>date", "gte", today)
    .order("created_at", { ascending: true })
    .limit(max * 4);
  // The website's own events first, then the AI's reads, so an AI copy of
  // a website's event finds it listed (and is folded in, or waits).
  const all = claims ?? [];
  const aiOn = autoPostingOn(env);
  const paused = new Map<string, boolean>();
  const isPaused = async (mandirId: string) => {
    if (!paused.has(mandirId)) {
      paused.set(mandirId, await autoPostPaused(db, mandirId));
    }
    return paused.get(mandirId)!;
  };
  const due = [
    ...all.filter((c) => takeable(c, today)),
    ...(aiOn ? all.filter((c) => retryable(c, today)) : []),
  ].slice(0, max);
  for (const claim of due) {
    if (Date.now() - started > budgetMs) break;
    if (retryable(claim, today) && (await isPaused(claim.mandir_id))) {
      result.left += 1;
      continue;
    }
    const taken = await reviewPoster(db, claim.id, "publish", "auto");
    if (!taken.ok) {
      if (DOUBTS.has(taken.error)) {
        result.left += 1;
      } else {
        result.failed += 1;
        result.problem ??= taken.problem ?? taken.error;
      }
      continue;
    }
    if (!taken.published) {
      result.merged += 1;
      continue;
    }
    result.published += 1;
    await db
      .from("event_claims")
      .update({ auto_published_at: now.toISOString() })
      .eq("id", claim.id);
    // Shown to the committee as something Toran did, to keep or undo.
    await db.from("autopilot_actions").insert({
      mandir_id: claim.mandir_id,
      at: now.toISOString(),
      kind: "added",
      event_id: taken.published.id,
      title: taken.published.title.slice(0, 200),
    });
  }
  return result;
}
