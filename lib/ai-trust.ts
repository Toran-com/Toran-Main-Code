import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

// Whether Toran posts what its AI reads for a mandir straight away
// (decision 0038). It does, until the committee has to correct or take
// down 2 of the last 5 events it posted that way; then that mandir's AI
// reads wait to be checked again, until the committee has published 5 in
// a row just as they were read. Off everywhere with AI_AUTO_POST=off.

export const LOOK_BACK = 5;
export const PAUSE_AT = 2;
export const RESUME_AFTER = 5;

export function autoPostingOn(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.AI_AUTO_POST?.trim().toLowerCase() !== "off";
}

// One event Toran posted by itself: whether the committee had to change a
// detail of it or take it down, and when.
export type Posted = { wrong: boolean; at: string | null };
// One AI read checked by the committee since: published as read, or not.
export type Checked = { asRead: boolean };

// Newest first, both.
export function paused(posted: Posted[], checkedSince: Checked[]): boolean {
  const wrong = posted.slice(0, LOOK_BACK).filter((p) => p.wrong).length;
  if (wrong < PAUSE_AT) return false;
  let run = 0;
  for (const c of checkedSince) {
    if (!c.asRead) break;
    run += 1;
  }
  return run < RESUME_AFTER;
}

// The details that matter most, compared as read and as published.
const KEY = ["title", "date", "time"] as const;
export function publishedAsRead(
  read: Record<string, unknown> | null,
  published: Record<string, unknown> | null,
): boolean {
  if (!read || !published) return false;
  return KEY.every(
    (k) =>
      String(read[k] ?? "")
        .trim()
        .toLowerCase() ===
      String(published[k] ?? "")
        .trim()
        .toLowerCase(),
  );
}

type Db = SupabaseClient<Database>;

export async function autoPostPaused(
  db: Db,
  mandirId: string,
): Promise<boolean> {
  const { data: posts } = await db
    .from("event_claims")
    .select("event_id, auto_published_at, event:events (status)")
    .eq("mandir_id", mandirId)
    .not("auto_published_at", "is", null)
    .order("auto_published_at", { ascending: false })
    .limit(LOOK_BACK);
  if (!posts?.length) return false;
  const ids = posts.flatMap((p) => (p.event_id ? [p.event_id] : []));
  const { data: fixes } = ids.length
    ? await db
        .from("event_corrections")
        .select("event_id, changed, outcome, at")
        .in("event_id", ids)
    : { data: [] };
  const posted: Posted[] = posts.map((p) => {
    const mine = (fixes ?? []).filter((f) => f.event_id === p.event_id);
    const bad = mine.filter(
      (f) => (f.changed ?? []).length > 0 || f.outcome === "removed",
    );
    const removed =
      (p.event as { status: string } | null)?.status === "removed";
    return {
      wrong: bad.length > 0 || removed,
      at:
        bad
          .map((f) => f.at)
          .sort()
          .at(-1) ?? (removed ? p.auto_published_at : null),
    };
  });
  const lastWrong = posted
    .flatMap((p) => (p.wrong && p.at ? [p.at] : []))
    .sort()
    .at(-1);
  if (!lastWrong) return false;
  const { data: since } = await db
    .from("event_claims")
    .select("status, read, proposed")
    .eq("mandir_id", mandirId)
    .is("auto_published_at", null)
    .in("status", ["accepted", "rejected"])
    .filter("proposed->>read", "eq", "machine")
    .gt("reviewed_at", lastWrong)
    .order("reviewed_at", { ascending: false })
    .limit(RESUME_AFTER);
  return paused(
    posted,
    (since ?? []).map((c) => ({
      asRead:
        c.status === "accepted" &&
        publishedAsRead(
          c.read as Record<string, unknown> | null,
          c.proposed as Record<string, unknown> | null,
        ),
    })),
  );
}
