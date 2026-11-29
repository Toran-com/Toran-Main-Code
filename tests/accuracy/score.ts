import { checkEvent } from "@/lib/event-form";
import { londonDate } from "@/lib/format";
import type { FoundEvent } from "@/lib/website-events";
import { groupSeries } from "@/lib/website-series";
import { copiesOf, inputFrom, oneOf } from "@/lib/website-sync";

// Scoring Toran's reading of a saved website against the right answers
// (decision 0035): every date each event happens on, with its time, end,
// place and price (scripts/accuracy-answers.py).

export type Answer = {
  title: string;
  date: string;
  time: string;
  end: string;
  place: string;
  price: string;
};

// One date of one event as Toran would put it on the mandir's page.
export type Shown = Answer & { event: number };

// The window scored: the six months after the site was saved.
export const WINDOW_DAYS = 180;

const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000)
    .toISOString()
    .slice(0, 10);

// What Toran would show from what it read: listings that are one
// repeating event made one, copies made one, and each event's dates as
// its own form would work them out (lib/event-form.ts).
export function shownDates(found: FoundEvent[], now: Date): Shown[] {
  const today = londonDate(now);
  const last = addDays(today, WINDOW_DAYS);
  const events = copiesOf(groupSeries(found, today)).map((g) => oneOf(g));
  return events.flatMap((e, i) => {
    const checked = checkEvent(inputFrom(e), now);
    const skipped = new Set(e.repeat?.skipped ?? []);
    // A one-off event has just its start; a repeating one, every date.
    const dates = !checked.ok
      ? [e.date]
      : checked.event.occurrences.length
        ? checked.event.occurrences.map((at) => londonDate(at))
        : [londonDate(checked.event.startsAt)];
    return [...new Set(dates)]
      .filter((d) => d >= today && d < last && !skipped.has(d))
      .map((date) => ({
        title: e.title,
        date,
        time: e.time,
        end: e.endTime ?? "",
        place: e.location ?? "",
        price: e.cost ?? "",
        event: i,
      }));
  });
}

const squash = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const words = (s: string) =>
  new Set(
    s
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((w) => w.length >= 2),
  );

// How alike two names are, 0 to 1: the share of the shorter name's words
// in the other (Toran tidies names, and keeps a Tamil or Gujarati name
// apart). Names with no Latin letters are compared whole.
export function likeness(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) {
    const [p, q] = [squash(a), squash(b)];
    return p && q && (p.includes(q) || q.includes(p)) ? 1 : 0;
  }
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / Math.min(x.size, y.size);
}

// The share of both names' words they share.
function wholeLikeness(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  const all = new Set([...x, ...y]).size;
  return all ? [...x].filter((w) => y.has(w)).length / all : 0;
}

// Close enough to be the same event.
const SAME = 0.6;

export type Score = {
  // Dates in the answers, and how many Toran showed.
  answers: number;
  found: number;
  // Dates Toran showed, and how many aren't in the answers (a copy of
  // one it already showed, or something that isn't there).
  shown: number;
  extra: number;
  // Of the dates found, how many had the right end, place and price.
  endRight: number;
  placeRight: number;
  priceRight: number;
  // Events on the page.
  events: number;
};

// Each date in the answers is matched with at most one date Toran
// showed (the same day and time, the closest name), and each of those
// with at most one answer.
export function matchDates(
  answers: Answer[],
  shown: Shown[],
): [answer: number, shown: number][] {
  const pairs: { a: number; s: number; like: number; whole: number }[] = [];
  answers.forEach((a, i) => {
    shown.forEach((s, j) => {
      if (s.date !== a.date || s.time !== a.time) return;
      const like = likeness(a.title, s.title);
      if (like >= SAME) {
        pairs.push({
          a: i,
          s: j,
          like,
          whole: wholeLikeness(a.title, s.title),
        });
      }
    });
  });
  // The closest first; of names alike, the one with fewest other words.
  pairs.sort((p, q) => q.like - p.like || q.whole - p.whole);
  const usedA = new Set<number>();
  const usedS = new Set<number>();
  const matched: [number, number][] = [];
  for (const { a, s } of pairs) {
    if (usedA.has(a) || usedS.has(s)) continue;
    usedA.add(a);
    usedS.add(s);
    matched.push([a, s]);
  }
  return matched;
}

export function score(answers: Answer[], shown: Shown[]): Score {
  const matched = matchDates(answers, shown);
  const result: Score = {
    answers: answers.length,
    found: 0,
    shown: shown.length,
    extra: 0,
    endRight: 0,
    placeRight: 0,
    priceRight: 0,
    events: new Set(shown.map((s) => s.event)).size,
  };
  for (const [i, j] of matched) {
    const [a, s] = [answers[i], shown[j]];
    result.found += 1;
    if (s.end === a.end) result.endRight += 1;
    // A place is right if it's the same place, however much of the
    // address each gives ("Sri Krishna Haveli" and "Sri Krishna Haveli,
    // Hilfield Lane, Watford").
    const [here, there] = [squash(s.place), squash(a.place)];
    if (
      here === there ||
      (here && there && (there.includes(here) || here.includes(there)))
    ) {
      result.placeRight += 1;
    }
    if (squash(s.price) === squash(a.price)) result.priceRight += 1;
  }
  result.extra = shown.length - matched.length;
  return result;
}

export function addScores(scores: Score[]): Score {
  const total = { ...scores[0] };
  for (const key of Object.keys(total) as (keyof Score)[]) {
    total[key] = scores.reduce((n, s) => n + s[key], 0);
  }
  return total;
}

// The shares the test holds Toran to: higher is better for each.
export function shares(s: Score) {
  const of = (n: number, d: number) => (d ? n / d : 1);
  return {
    // Of the dates on the website, how many Toran shows.
    found: of(s.found, s.answers),
    // Of the dates Toran shows, how many are on the website (once).
    right: of(s.shown - s.extra, s.shown),
    end: of(s.endRight, s.found),
    place: of(s.placeRight, s.found),
    price: of(s.priceRight, s.found),
  };
}
