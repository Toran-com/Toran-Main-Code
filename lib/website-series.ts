import { occurrenceDates, weekOfMonth } from "@/lib/recurrence";
import type { FoundEvent } from "@/lib/website-events";
import { repeatFromIcs } from "@/lib/website-repeat";

// Many websites list a weekly event date by date: "Sunday Love Feast" six
// times, a week apart, each its own listing. Families should see one
// event that repeats, not six, so listings with the same name at the same
// time whose dates follow one of Toran's repeats (every day, every week,
// every fortnight, the nth or last weekday of the month) become one
// repeating event, until the last date the website lists, missing out the
// dates it doesn't (decision 0033).
//
// Dates that don't follow a pattern (an ekadashi, which follows the moon;
// a concert series on odd Thursdays) stay as separate events: Toran
// doesn't guess.

// The fewest listings that make a new repeating event; two could be
// chance.
export const SERIES_MIN = 3;

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

// "New Year’s Eve" and "New Year's Eve" are the same name.
const nameOf = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export const seriesKey = (title: string, time: string) =>
  `series:${nameOf(title)}|${time}`.slice(0, 300);

const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

// The repeats these dates could be, as calendar rules.
function rulesFor(dates: string[]): string[] {
  const days = new Set(dates.map(weekday));
  const rules = ["FREQ=DAILY"];
  if (days.size !== 1) return rules;
  const day = DAYS[weekday(dates[0])];
  rules.push(`FREQ=WEEKLY;BYDAY=${day}`, `FREQ=WEEKLY;INTERVAL=2;BYDAY=${day}`);
  const weeks = new Set(dates.map((d) => weekOfMonth(d).week));
  if (weeks.size === 1 && [...weeks][0] <= 4) {
    rules.push(`FREQ=MONTHLY;BYDAY=${[...weeks][0]}${day}`);
  }
  if (dates.every((d) => weekOfMonth(d).last)) {
    rules.push(`FREQ=MONTHLY;BYDAY=-1${day}`);
  }
  return rules;
}

// The repeat that fits these dates (sorted, no copies) with the fewest
// dates missed out, if one fits closely enough: every listed date one of
// its dates, and at most one in four of its dates not listed.
export function fitRepeat(
  dates: string[],
): { rule: string; skipped: string[] } | null {
  if (dates.length < 2) return null;
  const last = dates.at(-1)!;
  const listed = new Set(dates);
  const allowed = dates.length >= SERIES_MIN ? Math.floor(dates.length / 4) : 0;
  let best: { rule: string; skipped: string[] } | null = null;
  for (const rule of rulesFor(dates)) {
    const all = occurrenceDates(
      `RRULE:${rule};UNTIL=${last.replaceAll("-", "")}`,
      dates[0],
    );
    if (!dates.every((d) => all.includes(d))) continue;
    const skipped = all.filter((d) => !listed.has(d));
    if (skipped.length > allowed) continue;
    if (!best || skipped.length < best.skipped.length) best = { rule, skipped };
  }
  return best;
}

// The website's listings, with those that are one repeating event made
// one. "followed" is the series Toran already follows for this website: a
// series keeps going down to its last date or two.
export function groupSeries(
  found: FoundEvent[],
  today: string,
  followed: ReadonlySet<string> = new Set(),
): FoundEvent[] {
  const groups = new Map<string, FoundEvent[]>();
  const rest: FoundEvent[] = [];
  for (const f of found) {
    if (f.repeat || f.date < today) {
      rest.push(f);
      continue;
    }
    const key = seriesKey(f.title, f.time);
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  const out = [...rest];
  for (const [key, listings] of groups) {
    // A website can list the same date twice (its events plugin and its
    // calendar): the first listing of each date stands for it.
    const byDate = new Map<string, FoundEvent>();
    for (const f of [...listings].sort((a, b) => a.date.localeCompare(b.date)))
      if (!byDate.has(f.date)) byDate.set(f.date, f);
    const dates = [...byDate.keys()];
    const members = listings.map((f) => f.key ?? "").filter(Boolean);
    const first: FoundEvent = { ...byDate.get(dates[0])! };
    // Changed when any of its dates last changed.
    const changed = listings
      .map((f) => f.modifiedAt ?? "")
      .sort()
      .at(-1);
    if (changed) first.modifiedAt = changed;
    else delete first.modifiedAt;
    const isFollowed = followed.has(key);
    if (dates.length < SERIES_MIN && !isFollowed) {
      out.push(...listings);
      continue;
    }
    if (dates.length === 1) {
      // A followed series down to its last date.
      out.push({
        ...first,
        key,
        members,
        repeat: {
          choice: "none",
          first: dates[0],
          until: "",
          skipped: [],
          source: `series|${dates[0]}`,
        },
      });
      continue;
    }
    const fit = fitRepeat(dates);
    const repeat =
      fit &&
      repeatFromIcs(
        `${fit.rule};UNTIL=${dates.at(-1)!.replaceAll("-", "")}`,
        dates[0],
        today,
        new Set(fit.skipped),
      );
    if (!fit || !repeat) {
      out.push(...listings);
      continue;
    }
    out.push({
      ...first,
      key,
      members,
      date: repeat.first,
      // Counted by its rule and its last date, so it isn't "changed"
      // just because a week has passed.
      repeat: { ...repeat, source: `series|${fit.rule}|${dates.at(-1)}` },
    });
  }
  return out;
}
