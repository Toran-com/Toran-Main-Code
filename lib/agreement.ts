import type { WaitReason } from "@/lib/ai-checks";
import { type Comparable, titleWords } from "@/lib/duplicates";

// One event, told by more than one source (decision 0039). The same event
// often reaches Toran from a mandir's website, a poster forwarded by
// email, a WhatsApp message and the committee. When two different sources
// give the same name, date and time, that's the strongest check Toran has
// that it was read right, so a waiting copy is posted. When they give the
// same event on nearby days, or at different times on the same day, one of
// them is probably wrong, so an AI read waits, and the committee sees both
// versions side by side. Pure, so each rule is tested on its own.

// Days apart that two copies of an event, named alike, are probably one
// event with a date read or written wrong. Further apart, they're more
// likely two events (a weekly satsang, say).
export const NEAR_DAYS = 3;

// Something already known for a mandir: an event listed, or an item in
// the review queue.
export type Version = Comparable & {
  kind: "event" | "queue";
  id: string;
  time: string;
  // Where a waiting item came from (lib/posters.ts POSTER_SOURCES).
  from?: string;
  // A listed event that repeats: a different date isn't a different
  // version of it.
  repeats?: boolean;
  // A waiting item a person discarded: no longer a version of anything.
  discarded?: boolean;
  // A waiting item that's still waiting (not discarded or published).
  pending?: boolean;
  // Why a waiting item waits (lib/ai-checks.ts).
  reasons?: readonly string[];
};

export type Disagreement<V extends Version = Version> = V & {
  // What the two versions disagree about.
  on: "date" | "time";
};

const plain = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();

// Whether two names are one event's: the same telling words, or all of
// one name's words in the other ("Annakut", "Nutan Varsh and Annakut").
// Names with no telling words only if written the same.
export function sameName(a: string, b: string): boolean {
  const x = titleWords(a);
  const y = titleWords(b);
  if (!x.size || !y.size) return plain(a) === plain(b);
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared === Math.min(x.size, y.size);
}

// Whether two names have exactly the same telling words.
function sameWords(a: string, b: string): boolean {
  const x = titleWords(a);
  const y = titleWords(b);
  if (!x.size || !y.size) return plain(a) === plain(b);
  return x.size === y.size && [...x].every((w) => y.has(w));
}

const daysApart = (a: string, b: string) =>
  Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) /
  86_400_000;

const minutes = (t: string) =>
  Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

// The waiting items from a different source that give exactly this
// event: the same name, the same day, and the same start time (or both
// all day). Two readings of one source (a website's events and its own
// pages) aren't two sources.
export function agreeing<V extends Version>(
  item: Comparable & { from: string },
  others: readonly V[],
): V[] {
  return others.filter(
    (o) =>
      o.kind === "queue" &&
      o.pending === true &&
      !o.discarded &&
      Boolean(o.from) &&
      o.from !== item.from &&
      o.date === item.date &&
      (o.time || "") === (item.time || "") &&
      sameWords(o.title, item.title),
  );
}

// The checks a second source settles, because they're about the date and
// time: not a date that's passed, a poster saying it's off, a possible
// copy, another version disagreeing, or events the committee takes down.
const SETTLED = new Set<string>([
  "weekday",
  "time",
  "evening",
  "morning",
  "festival",
] satisfies WaitReason[]);

export function settledByAgreement(reasons: readonly string[] = []): boolean {
  return reasons.every((r) => SETTLED.has(r));
}

// The versions that give this event differently: named alike within a
// few days of it on another date, or with the same name on its day at a
// time more than half an hour away. Nothing, if anything named alike on
// its own day agrees with it (a mandir with a morning and an evening
// aarti lists both). One entry for each event or item, the nearest first.
export function disagreements<V extends Version>(
  item: Comparable,
  others: readonly V[],
): Disagreement<V>[] {
  const named = others.filter(
    (o) => !o.discarded && sameName(item.title, o.title),
  );
  const itemTime = item.time || "";
  const agreesOnDay = named.some(
    (o) =>
      o.date === item.date &&
      (!itemTime ||
        !o.time ||
        Math.abs(minutes(o.time) - minutes(itemTime)) <= 30),
  );
  if (agreesOnDay) return [];
  const found: Disagreement<V>[] = [];
  const seen = new Set<string>();
  const byNearest = [...named].sort(
    (a, b) => daysApart(a.date, item.date) - daysApart(b.date, item.date),
  );
  for (const o of byNearest) {
    if (seen.has(o.id)) continue;
    if (o.date === item.date) {
      // On the same day, only exactly the same name: "Mangla aarti" and
      // "Shayan aarti" are two events, and so may "Aarti" and "Shayan
      // aarti" be.
      if (!sameWords(o.title, item.title)) continue;
      seen.add(o.id);
      found.push({ ...o, on: "time" });
    } else if (!o.repeats && daysApart(o.date, item.date) <= NEAR_DAYS) {
      seen.add(o.id);
      found.push({ ...o, on: "date" });
    }
  }
  return found;
}

// Each source as a committee would say it.
const SAID_BY: Record<string, string> = {
  whatsapp: "a WhatsApp message",
  email: "an email",
  printed: "a printed poster",
  facebook: "a Facebook post",
  website: "your website",
  visitor: "a visitor",
};

// "Your website and an email gave the same date and time.", for an event
// Toran posted because two sources agreed.
export function agreedLine(from: string | null, confirmedBy: string): string {
  const a = (from && SAID_BY[from]) || "one source";
  const b = SAID_BY[confirmedBy] ?? "another";
  const both = `${a} and ${b}`;
  return `${both[0].toUpperCase()}${both.slice(1)} gave the same date and time.`;
}
