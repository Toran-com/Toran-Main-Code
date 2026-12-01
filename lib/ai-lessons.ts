import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { titleWords } from "@/lib/duplicates";
import type { EventInput } from "@/lib/event-form";
import { londonDate, londonTime } from "@/lib/london";

// What Toran learns from committees correcting what its AI read (decision
// 0038). Every AI read keeps what was read (event_claims.read); what a
// committee published, or what the event became after they fixed it, is
// compared with it. Two uses:
//
// - Lessons: a mandir's recent corrections, told to the AI before it reads
//   that mandir's next poster ("'Aarti' was read at 07:00; the committee
//   changed it to 19:00"), so it reads their posters their way.
// - Rules: the same correction made again and again (3 times) is made by
//   Toran itself on later reads, before any check; a kind of event taken
//   down again and again (twice) always waits to be checked.
//
// Only event details are used, never who corrected them. Pure apart from
// lessonsFor, which reads the rows.

export type Field = "title" | "date" | "time" | "end" | "place" | "kind";

export type Correction = {
  field: Field;
  // The event's name as read, and the value read and what it became.
  title: string;
  from: string;
  to: string;
};

// A correction made often enough to make every time.
export type Rule = { field: Field; from: string; to: string };

export type Lessons = {
  // For the AI, newest first.
  lines: string[];
  rules: Rule[];
  // Names of events the committee keeps taking down.
  held: string[];
};

export const NO_LESSONS: Lessons = { lines: [], rules: [], held: [] };

// Corrections looked at, lessons told, and how often makes a rule.
const LOOKED_AT = 40;
const TOLD = 8;
const RULE_AFTER = 3;
const HOLD_AFTER = 2;

// One AI read and what became of it.
export type ReadOutcome = {
  read: Partial<EventInput>;
  // What was published (the committee's corrected details), or what the
  // event is now; null when it was discarded or taken down.
  became: Partial<EventInput> | null;
};

const clean = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";
const place = (e: Partial<EventInput>) =>
  clean(e.location_note) || clean(e.venue_name);

function corrections(o: ReadOutcome): Correction[] {
  if (!o.became) return [];
  const title = clean(o.read.title);
  const pairs: [Field, string, string][] = [
    ["title", title, clean(o.became.title)],
    ["date", clean(o.read.date), clean(o.became.date)],
    ["time", clean(o.read.time), clean(o.became.time)],
    ["end", clean(o.read.end_time), clean(o.became.end_time)],
    ["place", place(o.read), place(o.became)],
    ["kind", clean(o.read.kind), clean(o.became.kind)],
  ];
  return pairs.flatMap(([field, from, to]) => {
    // Something the AI left out and the committee filled in is a gap, not
    // a mistake; only a value it got wrong is a lesson.
    if (!from || from === to) return [];
    if (field === "title" && from.toLowerCase() === to.toLowerCase()) {
      return [];
    }
    if (field === "end" && !to) return [];
    return [{ field, title, from, to }];
  });
}

const LABELS: Record<Field, string> = {
  title: "name",
  date: "date",
  time: "start time",
  end: "end time",
  place: "place",
  kind: "kind of event",
};

function lessonLine(c: Correction): string {
  if (c.field === "title") {
    return `"${c.from}" was renamed "${c.to}" by the committee.`;
  }
  const to = c.to || "nothing (no time: all day)";
  return `"${c.title}": the ${LABELS[c.field]} was read as ${c.from}; the committee changed it to ${to}.`;
}

// Outcomes newest first.
export function learn(outcomes: ReadOutcome[]): Lessons {
  const found = outcomes.flatMap(corrections);
  const lines: string[] = [];
  for (const c of found) {
    const line = lessonLine(c);
    if (!lines.includes(line)) lines.push(line);
  }

  // Taken down: events named alike, discarded or removed again and again.
  const removed = outcomes
    .filter((o) => !o.became && clean(o.read.title))
    .map((o) => clean(o.read.title));
  const held: string[] = [];
  for (const title of removed) {
    const words = titleWords(title);
    const key = [...words].sort().join(" ");
    if (!key || held.some((h) => [...titleWords(h)].sort().join(" ") === key))
      continue;
    const times = removed.filter(
      (t) => [...titleWords(t)].sort().join(" ") === key,
    ).length;
    if (times >= HOLD_AFTER) held.push(title);
  }
  for (const title of held) {
    const line = `Events like "${title}" were taken down by the committee: they don't want them listed.`;
    if (!lines.includes(line)) lines.unshift(line);
  }

  // The same correction, made often enough.
  const counts = new Map<string, { rule: Rule; n: number }>();
  for (const c of found) {
    // A date is particular to its event; the rest can repeat.
    if (c.field === "date") continue;
    const key = `${c.field}\u0000${c.from}\u0000${c.to}`;
    const seen = counts.get(key);
    if (seen) seen.n += 1;
    else
      counts.set(key, {
        rule: { field: c.field, from: c.from, to: c.to },
        n: 1,
      });
  }
  const rules = [...counts.values()]
    .filter((c) => c.n >= RULE_AFTER)
    .map((c) => c.rule);

  return { lines: lines.slice(0, TOLD), rules, held };
}

// Makes the corrections a committee always makes, on a new read. Which
// rules changed it, for the record.
export function applyRules(
  input: EventInput,
  rules: Rule[],
): { input: EventInput; applied: Rule[] } {
  const out: EventInput = { ...input };
  const applied: Rule[] = [];
  for (const rule of rules) {
    switch (rule.field) {
      case "title":
        if (out.title.trim() === rule.from) out.title = rule.to;
        else continue;
        break;
      case "time":
        if (out.time === rule.from) out.time = rule.to;
        else continue;
        break;
      case "end":
        if ((out.end_time ?? "") === rule.from) out.end_time = rule.to;
        else continue;
        break;
      case "place":
        if (place(out) === rule.from) {
          out.location_note = rule.to;
          out.venue_name = "";
          out.venue_postcode = "";
        } else continue;
        break;
      case "kind":
        if ((out.kind ?? "") === rule.from) out.kind = rule.to;
        else continue;
        break;
      default:
        continue;
    }
    applied.push(rule);
  }
  return { input: out, applied };
}

// What the AI is told about a mandir before reading for it.
export function lessonsPrompt(lessons: Lessons): string {
  if (!lessons.lines.length) return "";
  return [
    "This mandir's committee corrected some of your earlier readings of their posters and pages. Read theirs the way these show, where they apply:",
    ...lessons.lines.map((l) => `- ${l}`),
  ].join("\n");
}

type Db = SupabaseClient<Database>;

type EventRow = {
  title: string;
  starts_at: string;
  all_day: boolean;
  ends_at: string | null;
  location_note: string | null;
  venue_name: string | null;
  kind: string | null;
  status: string;
};

// An event as the form would have it, to compare with what was read.
function asInput(e: EventRow): Partial<EventInput> {
  const start = new Date(e.starts_at);
  return {
    title: e.title,
    date: londonDate(start),
    time: e.all_day ? "" : londonTime(start),
    end_time: e.ends_at ? londonTime(new Date(e.ends_at)) : "",
    location_note: e.location_note ?? "",
    venue_name: e.venue_name ?? "",
    kind: e.kind ?? "",
  };
}

// The mandir's recent AI reads, and what became of each: discarded;
// published as corrected; or, posted straight away, the event as the
// committee left it (taken down counts as discarded).
export async function lessonsFor(db: Db, mandirId: string): Promise<Lessons> {
  const { data } = await db
    .from("event_claims")
    .select(
      "status, read, proposed, auto_published_at, event:events (title, starts_at, all_day, ends_at, location_note, venue_name, kind, status)",
    )
    .eq("mandir_id", mandirId)
    .in("status", ["accepted", "rejected"])
    .filter("proposed->>read", "eq", "machine")
    .order("created_at", { ascending: false })
    .limit(LOOKED_AT);
  return learn(
    (data ?? []).flatMap((row): ReadOutcome[] => {
      const read = (row.read ?? row.proposed) as Partial<EventInput> | null;
      if (!read) return [];
      if (row.status === "rejected") return [{ read, became: null }];
      const event = row.event as EventRow | null;
      if (row.auto_published_at) {
        if (!event) return [];
        // Removed, not cancelled: an event that's off was read right.
        if (event.status === "removed") {
          return [{ read, became: null }];
        }
        return [{ read, became: asInput(event) }];
      }
      return [{ read, became: row.proposed as Partial<EventInput> }];
    }),
  );
}

// Everything to read for a mandir with: who it's for, today, and what its
// committee's corrections taught (told to the AI, and used again when its
// reads are queued).
export async function readingFor(
  db: Db,
  mandir: { id: string; name: string; town: string },
  now = new Date(),
): Promise<{
  lessons: Lessons;
  context: { mandir: string; today: string; lessons: string };
}> {
  const lessons = await lessonsFor(db, mandir.id);
  return {
    lessons,
    context: {
      mandir: `${mandir.name}, ${mandir.town}`,
      today: londonDate(now),
      lessons: lessonsPrompt(lessons),
    },
  };
}
