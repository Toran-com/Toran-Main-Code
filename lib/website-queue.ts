import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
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

type Db = SupabaseClient<Database>;

// At most this many a run, and for at most this long, so the website job
// keeps its time. Items left waiting are tried again the next run, so the
// whole queue is gone through every night.
export const QUEUE_PER_RUN = 300;
export const QUEUE_BUDGET_MS = 90_000;

export type QueueResult = {
  // Published as new events; folded into an event already listed; left
  // waiting (a possible copy, a failed check, or someone else got there).
  published: number;
  merged: number;
  left: number;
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

export async function publishWaitingWebsiteEvents(
  db: Db,
  {
    now = new Date(),
    max = QUEUE_PER_RUN,
    budgetMs = QUEUE_BUDGET_MS,
  }: { now?: Date; max?: number; budgetMs?: number } = {},
): Promise<QueueResult> {
  const started = Date.now();
  const result: QueueResult = { published: 0, merged: 0, left: 0 };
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
    .limit(max * 2);
  const due = (claims ?? []).filter((c) => takeable(c, today)).slice(0, max);
  for (const claim of due) {
    if (Date.now() - started > budgetMs) break;
    const taken = await reviewPoster(db, claim.id, "publish", "auto");
    if (!taken.ok) {
      result.left += 1;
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
