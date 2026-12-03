import { titleWords } from "@/lib/duplicates";
import type { EventInput } from "@/lib/event-form";

// Whether an event Toran's AI read off a poster, a message or a web page
// was read well enough to go on the mandir's page straight away (decision
// 0038). The AI's own sense of how sure it is isn't reliable, so these are
// checks Toran makes itself; an event that fails any of them waits for the
// committee to check, as every AI read did before. Pure, so each rule is
// tested on its own.

// What the AI says about the event beyond its details: the weekday written
// next to its date, and whether the poster says it's cancelled or moved.
export type ReadNotes = {
  weekday?: string;
  // False when no year was written with the date and the AI worked it out.
  yearWritten?: boolean;
  notice?: "on" | "cancelled" | "changed";
};

// A festival's dates, for checking an event named after it.
export type FestivalDates = {
  name: string;
  starts_on: string;
  ends_on: string;
};

export type CheckContext = {
  today: string;
  festivals: FestivalDates[];
  // Something already listed or waiting that this may be the same as
  // (lib/duplicates.ts "maybe"). (Another version disagreeing about it
  // is lib/agreement.ts.)
  lookAlike: boolean;
  // Names the committee keeps taking down (lib/ai-lessons.ts).
  held: string[];
};

// Why an event waits, as the committee reads it.
export const WAIT_REASONS = {
  past: "its date has passed",
  far: "its date is more than a year away",
  year: "no year was written with it and it's most of a year away, so it may already have happened",
  weekday: "the weekday on the poster doesn't match the date",
  time: "its time looks unusual",
  evening: "it sounds like an evening event but was read as morning",
  morning:
    "it sounds like a morning event but was read as afternoon or evening",
  festival: "its date isn't when that festival falls",
  lookAlike: "it may already be on your page",
  disagree: "another version of it gives a different date or time",
  notice: "the poster says it's cancelled or moved",
  held: "you've taken down events like this before",
} as const;

export type WaitReason = keyof typeof WAIT_REASONS;

const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

// "Sun", "sunday", "Sunday 8th": the weekday it names, 0 for Sunday, or
// null.
export function weekdayOf(written: string): number | null {
  const word = written.trim().toLowerCase().slice(0, 3);
  if (word.length < 3) return null;
  const day = WEEKDAYS.findIndex((d) => d.startsWith(word));
  return day < 0 ? null : day;
}

// How far ahead an event with no year written may be before it waits.
export const GUESSED_YEAR_DAYS = 300;

const dayOfWeek = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000)
    .toISOString()
    .slice(0, 10);

// Words that say an event is in the evening, or the morning.
const EVENING =
  /\b(evening|night|sandhya|sanjh|saanj|shayan|raas|ras|garba|dandiya|deepotsav|deep\s?daan|jagran|fireworks?|dinner)\b/i;
const MORNING =
  /\b(morning|prabhat|prabhatferi|mangla|mangala|kakad|sunrise|breakfast|suprabhatam)\b/i;

// Words on a poster that say an event is off or has moved.
const NOTICE =
  /\b(cancell?ed|cancell?ation|postponed|called off|rescheduled|moved to|new date|change of (date|time|venue)|no longer)\b/i;

// The ways a festival is named: "Annakut and New Year" is either;
// "Uttarayan (Makar Sankranti)" is either; "Maha Shivaratri" is Shivaratri.
const NOT_TELLING = new Set(["maha", "shri", "shree", "sri"]);

function festivalNames(name: string): Set<string>[] {
  return name
    .split(/\s+and\s+|[()]/i)
    .map((part) => {
      const words = titleWords(part);
      for (const w of NOT_TELLING) words.delete(w);
      return words;
    })
    .filter((words) => words.size > 0);
}

// "New Year" in English on its own is as often 1 January's ("New Year's
// Eve"): it's only the Hindu New Year when the name says so another way.
const ENGLISH_NEW_YEAR = /\bnew\s+year/i;
const HINDU_NEW_YEAR =
  /nutan|nootan|varsh|bestu|navu|vikram|samvat|gujarati|hindu|annak/i;

// The festivals an event's name is about.
export function festivalsNamed(
  title: string,
  festivals: FestivalDates[],
): FestivalDates[] {
  const words = titleWords(title);
  const calendarNewYear =
    ENGLISH_NEW_YEAR.test(title) && !HINDU_NEW_YEAR.test(title);
  return festivals.filter((f) =>
    festivalNames(f.name).some(
      (name) =>
        [...name].every((w) => words.has(w)) &&
        !(calendarNewYear && name.size === 1 && name.has("newyear")),
    ),
  );
}

// Whether a festival's date fits: within its days, or a day either side
// (Holika Dahan the night before, Annakut the day after). Festivals with
// no known date near the event can't be checked, so they don't hold it.
function festivalFits(date: string, festivals: FestivalDates[]): boolean {
  const near = festivals.filter(
    (f) => f.starts_on <= addDays(date, 60) && f.ends_on >= addDays(date, -60),
  );
  if (!near.length) return true;
  return near.some(
    (f) => date >= addDays(f.starts_on, -1) && date <= addDays(f.ends_on, 1),
  );
}

export function waitReasons(
  input: EventInput,
  notes: ReadNotes,
  context: CheckContext,
): WaitReason[] {
  const reasons: WaitReason[] = [];
  const text = `${input.title} ${input.summary}`;

  if (input.date < context.today) reasons.push("past");
  if (input.date > addDays(context.today, 400)) reasons.push("far");
  // No year written, and most of a year away: often an event that has
  // already happened this year, put into next year.
  else if (
    notes.yearWritten === false &&
    input.date > addDays(context.today, GUESSED_YEAR_DAYS)
  ) {
    reasons.push("year");
  }

  const written = notes.weekday ? weekdayOf(notes.weekday) : null;
  if (written !== null && written !== dayOfWeek(input.date)) {
    reasons.push("weekday");
  }

  if (input.time) {
    const hour = Number(input.time.slice(0, 2));
    if (hour < 5 || hour >= 23) reasons.push("time");
    else if (hour < 12 && EVENING.test(text) && !MORNING.test(text)) {
      reasons.push("evening");
    } else if (hour >= 13 && MORNING.test(text) && !EVENING.test(text)) {
      reasons.push("morning");
    }
  }

  const named = festivalsNamed(input.title, context.festivals);
  if (named.length && !festivalFits(input.date, named)) {
    reasons.push("festival");
  }

  if (context.lookAlike) reasons.push("lookAlike");
  if ((notes.notice && notes.notice !== "on") || NOTICE.test(text)) {
    reasons.push("notice");
  }

  const words = titleWords(input.title);
  if (
    context.held.some((held) => {
      const h = titleWords(held);
      return h.size > 0 && [...h].every((w) => words.has(w));
    })
  ) {
    reasons.push("held");
  }
  return reasons;
}

export function describeWait(reasons: WaitReason[]): string {
  const said = reasons.map((r) => WAIT_REASONS[r]);
  if (said.length <= 1) return said[0] ?? "";
  return `${said.slice(0, -1).join(", ")} and ${said.at(-1)}`;
}

// The reasons saved with a waiting read, ignoring any not known.
export function waitReasonsFrom(value: unknown): WaitReason[] {
  return Array.isArray(value)
    ? value.filter(
        (r): r is WaitReason => typeof r === "string" && r in WAIT_REASONS,
      )
    : [];
}
