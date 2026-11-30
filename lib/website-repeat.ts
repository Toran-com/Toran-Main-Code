import { londonDate } from "@/lib/london";
import { occurrenceDates, parseRule, type Repeat } from "@/lib/recurrence";

// A calendar's repeating event (an iCalendar RRULE: "every Saturday", "the
// first Sunday of the month", "every day until the 10th") as one of the
// repeats Toran's own events use (lib/recurrence.ts), from its next date.
// Patterns Toran can't show (every third week, the 15th of each month,
// yearly) aren't guessed at: the caller keeps just the next date.

export type SourceRepeat = {
  // The event form's choice: daily, weekly, fortnightly, monthly,
  // monthly-last, days:1,2,3 — or "none" when only one date is left.
  choice: string;
  // The next date it happens (on or after today, not a skipped one).
  first: string;
  // Its last date (YYYY-MM-DD), within a year of the first; "" when the
  // calendar gives none (Toran then repeats it for a year, and renews it).
  until: string;
  // Dates still to come that are skipped.
  skipped: string[];
  // The calendar's own rule and first date, unchanged, to tell later whether
  // the website changed it.
  source: string;
};

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const YEAR_DAYS = 365;

const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000)
    .toISOString()
    .slice(0, 10);

// UNTIL as a London date: "20261231", "20261231T235959Z".
function untilDate(value: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(
    value.trim(),
  );
  if (!m) return null;
  if (m[4] && m[7]) {
    return londonDate(
      new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`),
    );
  }
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function choiceFor(repeat: Repeat): string {
  if (repeat.kind === "daily") return "daily";
  if (repeat.kind === "days") return `days:${repeat.days.join(",")}`;
  if (repeat.kind === "weekly") {
    return repeat.interval === 1 ? "weekly" : "fortnightly";
  }
  return repeat.week === -1 ? "monthly-last" : "monthly";
}

export function repeatFromIcs(
  rrule: string,
  start: string,
  today: string,
  skipped: ReadonlySet<string> = new Set(),
): SourceRepeat | null {
  const parts = Object.fromEntries(
    rrule
      .replace(/^RRULE:/i, "")
      .split(";")
      .map((p) => p.split("=") as [string, string])
      .map(([k, v]) => [k.toUpperCase(), (v ?? "").toUpperCase()]),
  );
  const source = `${start}|${rrule}`;
  const single = (date: string): SourceRepeat => ({
    choice: "none",
    first: date,
    until: "",
    skipped: [],
    source,
  });
  // Toran's own rules need a last date: the calendar's, or a year on.
  const horizon = addDays(today > start ? today : start, YEAR_DAYS);
  let until = parts.UNTIL ? untilDate(parts.UNTIL) : null;
  if (parts.UNTIL && !until) return null;
  const freq = parts.FREQ;
  let byday = parts.BYDAY ?? "";
  // A weekly rule with no day repeats on the first date's day.
  if (freq === "WEEKLY" && !byday) {
    byday = DAYS[new Date(`${start}T00:00:00Z`).getUTCDay()];
  }
  const clean = [
    `FREQ=${freq}`,
    parts.INTERVAL ? `INTERVAL=${parts.INTERVAL}` : "",
    byday ? `BYDAY=${byday}` : "",
  ]
    .filter(Boolean)
    .join(";");
  const ruleUntil = (last: string) =>
    `RRULE:${clean};UNTIL=${last.replaceAll("-", "")}`;
  // Only the patterns Toran can show; any other part (BYMONTHDAY,
  // BYSETPOS, a third-weekly INTERVAL…) means it isn't one of them.
  const known = new Set([
    "FREQ",
    "INTERVAL",
    "BYDAY",
    "UNTIL",
    "COUNT",
    "WKST",
  ]);
  if (Object.keys(parts).some((k) => !known.has(k))) return null;
  if (!parseRule(ruleUntil(horizon))) return null;
  // Toran counts a weekly event's dates from its first; a calendar's first
  // date can be before the first day it actually happens ("every
  // Saturday", starting on a Friday).
  let anchor = start;
  if (freq === "WEEKLY" && /^(SU|MO|TU|WE|TH|FR|SA)$/.test(byday)) {
    while (DAYS[new Date(`${anchor}T00:00:00Z`).getUTCDay()] !== byday) {
      anchor = addDays(anchor, 1);
    }
  }

  if (parts.COUNT) {
    const count = Number(parts.COUNT);
    if (!Number.isInteger(count) || count < 1) return null;
    const all = occurrenceDates(
      ruleUntil(addDays(anchor, YEAR_DAYS * 2)),
      anchor,
    );
    until = all[Math.min(count, all.length) - 1] ?? anchor;
  }
  const last = until && until < horizon ? until : horizon;
  const upcoming = occurrenceDates(ruleUntil(last), anchor).filter(
    (d) => d >= today,
  );
  const dates = upcoming.filter((d) => !skipped.has(d));
  if (!dates.length) return null;
  const first = dates[0];
  if (dates.length === 1) return single(first);
  // Within a year of its next date, as Toran's events are.
  const capped = addDays(first, YEAR_DAYS);
  const end = until && until < capped ? until : "";
  const parsed = parseRule(ruleUntil(last));
  if (!parsed) return null;
  return {
    choice: choiceFor(parsed.repeat),
    first,
    until: end,
    skipped: upcoming.filter((d) => d > first && skipped.has(d)),
    source,
  };
}

// A repeat Toran can't show as one event (once a year, the 15th of each
// month, every third week): its next date, as a one-off, which moves on
// to the following one after it. Null when none is left, or the rule
// needs more than stepping on from the first date (BYDAY, BYSETPOS…).
export function nextDateOf(
  rrule: string,
  start: string,
  today: string,
  skipped: ReadonlySet<string> = new Set(),
): string | null {
  const parts = Object.fromEntries(
    rrule
      .replace(/^RRULE:/i, "")
      .split(";")
      .map((p) => p.split("=") as [string, string])
      .map(([k, v]) => [k.toUpperCase(), (v ?? "").toUpperCase()]),
  );
  const simple = new Set([
    "FREQ",
    "INTERVAL",
    "UNTIL",
    "COUNT",
    "WKST",
    "BYMONTHDAY",
    "BYMONTH",
  ]);
  if (Object.keys(parts).some((k) => !simple.has(k))) return null;
  const every = Number(parts.INTERVAL ?? 1);
  const count = parts.COUNT ? Number(parts.COUNT) : Infinity;
  const until = parts.UNTIL ? untilDate(parts.UNTIL) : null;
  if (!Number.isInteger(every) || every < 1 || (parts.UNTIL && !until)) {
    return null;
  }
  const [y, m, d] = start.split("-").map(Number);
  const day = parts.BYMONTHDAY ? Number(parts.BYMONTHDAY) : d;
  const month = parts.BYMONTH ? Number(parts.BYMONTH) : m;
  if (!(day >= 1 && day <= 31) || !(month >= 1 && month <= 12)) return null;
  const horizon = addDays(today, YEAR_DAYS * 2);
  let seen = 0;
  for (let n = 0; n < 2000; n++) {
    let date: string;
    if (parts.FREQ === "DAILY") date = addDays(start, n * every);
    else if (parts.FREQ === "WEEKLY") date = addDays(start, n * 7 * every);
    else if (parts.FREQ === "MONTHLY" || parts.FREQ === "YEARLY") {
      const months =
        parts.FREQ === "MONTHLY"
          ? m - 1 + n * every
          : month - 1 + 12 * n * every;
      const at = new Date(Date.UTC(y, months, day));
      // The 31st in a short month, the 29th of February: not that time.
      if (at.getUTCDate() !== day) continue;
      date = at.toISOString().slice(0, 10);
    } else return null;
    if (date < start) continue;
    if (date > horizon || (until && date > until)) return null;
    seen += 1;
    if (seen > count) return null;
    if (date >= today && !skipped.has(date)) return date;
  }
  return null;
}
