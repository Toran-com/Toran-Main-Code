import { type FestivalDates, waitReasons } from "@/lib/ai-checks";
import { applyRules, type Lessons, lessonsFor } from "@/lib/ai-lessons";
import { autoPostingOn, autoPostPaused } from "@/lib/ai-trust";
import { alreadyKnown, comparableInput, knownFor } from "@/lib/duplicate-check";
import { compareEvents } from "@/lib/duplicates";
import { checkEvent, type EventInput } from "@/lib/event-form";
import { londonDate } from "@/lib/london";
import type { ReadEvent } from "@/lib/poster-reader";
import { reviewPoster } from "@/lib/poster-review";
import { POSTER_SOURCES, type PosterSource } from "@/lib/posters";
import type { createSessionClient } from "@/lib/supabase/session";

// Putting posters into the review queue (event_claims), for Toran
// (/ops/posters) and for committees reading their own posters
// (/manage/<mandir>). Row-level security decides who may add to which
// mandir's queue.

type Db = NonNullable<Awaited<ReturnType<typeof createSessionClient>>>;

// One source per mandir and kind of message, reused.
export async function posterSource(
  supabase: Db,
  mandirId: string,
  from: PosterSource,
): Promise<string | null> {
  const source = POSTER_SOURCES[from];
  const { data: existing } = await supabase
    .from("sources")
    .select("id")
    .eq("mandir_id", mandirId)
    .eq("kind", source.kind)
    .eq("label", source.label)
    .limit(1)
    .maybeSingle();
  if (existing) return existing.id;
  const { data: created } = await supabase
    .from("sources")
    .insert({ mandir_id: mandirId, kind: source.kind, label: source.label })
    .select("id")
    .single();
  return created?.id ?? null;
}

// Events Toran's AI read off a poster, a message or a web page. Anything
// already listed, waiting or discarded is left out (and the same event
// twice on one poster). The rest is posted straight away when Toran's
// checks pass (decision 0038), after making the corrections this mandir's
// committee always makes; otherwise it waits in the review queue, with
// the reasons it waits. Either way, what the AI read is kept as read, to
// learn from (lib/ai-lessons.ts).
export type QueueResult = {
  // Added to the queue, posted or not; left out; posted; waiting.
  added: number;
  skipped: number;
  queued: EventInput[];
  posted: EventInput[];
  waiting: EventInput[];
};

export async function queueRead(
  supabase: Db,
  mandirId: string,
  from: PosterSource,
  events: (EventInput | ReadEvent)[],
  link: string,
  {
    lessons,
    now = new Date(),
    env = process.env,
  }: {
    lessons?: Lessons;
    now?: Date;
    env?: Record<string, string | undefined>;
  } = {},
): Promise<QueueResult> {
  const known = (await knownFor(supabase, [mandirId])).get(mandirId) ?? [];
  const sourceId = await posterSource(supabase, mandirId, from);
  const learned = lessons ?? (await lessonsFor(supabase, mandirId));
  const autoOn =
    autoPostingOn(env) && !(await autoPostPaused(supabase, mandirId));
  const festivals = autoOn
    ? await festivalDatesNear(
        supabase,
        events.map((e) => e.date),
      )
    : [];
  const today = londonDate(now);
  let added = 0;
  let skipped = 0;
  const queued: EventInput[] = [];
  const posted: EventInput[] = [];
  const waiting: EventInput[] = [];
  for (const event of events) {
    const { notes, ...asRead } = event as ReadEvent;
    const { input, applied } = applyRules(asRead, learned.rules);
    const item = comparableInput(input);
    if (!checkEvent(input).ok || alreadyKnown(item, known)) {
      skipped += 1;
      continue;
    }
    const reasons = autoOn
      ? waitReasons(input, notes ?? {}, {
          today,
          festivals,
          lookAlike: known.some((k) => compareEvents(item, k) === "maybe"),
          held: learned.held,
        })
      : [];
    const { data: claim, error } = await supabase
      .from("event_claims")
      .insert({
        mandir_id: mandirId,
        source_id: sourceId,
        proposed: {
          ...input,
          from,
          link,
          read: "machine",
          // The committee's usual corrections, made for them.
          ...(applied.length && {
            fixed: applied.map((r) => r.field),
          }),
        },
        // As the AI read it, before those corrections.
        read: { ...asRead, from, link, read: "machine" },
        // Lower than a typed-up poster: nobody has looked at it yet.
        confidence: 0.4,
        wait_reasons: reasons,
      })
      .select("id")
      .single();
    if (error || !claim) {
      skipped += 1;
      continue;
    }
    added += 1;
    queued.push(input);
    // The same event twice on one poster is queued once.
    known.push({
      ...item,
      time: input.time,
      kind: "queue",
      id: "",
      discarded: false,
    });
    if (autoOn && !reasons.length) {
      const result = await reviewPoster(supabase, claim.id, "publish", "auto");
      if (result.ok) {
        await supabase
          .from("event_claims")
          .update({ auto_published_at: now.toISOString() })
          .eq("id", claim.id);
        posted.push(input);
        continue;
      }
      // Something already listed looked like it after all.
      await supabase
        .from("event_claims")
        .update({ wait_reasons: ["lookAlike"] })
        .eq("id", claim.id)
        .eq("status", "pending");
    }
    waiting.push(input);
  }
  return { added, skipped, queued, posted, waiting };
}

// The dates of festivals near these days, to check events named after
// them (lib/ai-checks.ts).
async function festivalDatesNear(
  supabase: Db,
  dates: string[],
): Promise<FestivalDates[]> {
  const valid = dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  if (!valid.length) return [];
  const shift = (d: string, n: number) =>
    new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000)
      .toISOString()
      .slice(0, 10);
  const { data } = await supabase
    .from("festival_dates")
    .select("starts_on, ends_on, festival:festivals (name)")
    .lte("starts_on", shift(valid.at(-1)!, 60))
    .gte("ends_on", shift(valid[0], -60));
  return (data ?? []).flatMap((d) =>
    d.festival
      ? [{ name: d.festival.name, starts_on: d.starts_on, ends_on: d.ends_on }]
      : [],
  );
}
