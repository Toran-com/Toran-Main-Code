import type { SupabaseClient } from "@supabase/supabase-js";
import { syncAartiEvents } from "@/lib/aarti-events";
import { type AiFault, stopsReading } from "@/lib/ai-fault";
import type { Database } from "@/lib/database.types";
import {
  cleanTimes,
  mayFillTimes,
  mentionsDailyTimes,
  readDailyTimes,
} from "@/lib/daily-times";
import { readAartis, readSessions } from "@/lib/opening-hours";
import {
  costPence,
  mostOneReadCosts,
  pageModel,
  wordsHash,
} from "@/lib/page-text";
import { posterReadingOn } from "@/lib/poster-reader";
import { fetchTimesPages } from "@/lib/website-check";
import { aiBudgetLeft } from "@/lib/website-connect";

// Each night (/api/cron/times): a few mandirs' websites, longest ago first,
// are looked at for the mandir's regular times (decision 0040). Their
// words are read with AI only when they've changed since last time, and
// only within the month's AI budget (decision 0037's cap). What passes
// Toran's checks (lib/daily-times.ts cleanTimes) goes on the mandir's page
// straight away, and its aartis into What's on, unless a person has given
// the times. Mandirs whose times a person gave aren't looked at.

type Db = SupabaseClient<Database>;

export const TIMES_PER_RUN = 12;
// Every mandir with a website is looked at for whether it may be filled
// (mayFillTimes): there are only a few hundred.
const CANDIDATES = 1000;
// The most of a website's words sent in one read (its pages together).
export const MAX_SENT_CHARS = 9000;

export type TimesMandir = {
  id: string;
  slug: string;
  name: string;
  town: string;
  website: string;
  opening_hours: unknown;
  aarti_times: unknown;
  times_from: string | null;
  times_hash: string | null;
};

export type TimesOutcome =
  | "unreachable"
  | "none"
  | "unchanged"
  | "capped"
  | "failed"
  | "nothing read"
  | "same"
  | "filled"
  | "updated";

// Looks at one mandir's website for its times and puts what passes on its
// page. "budget.left" goes down as it spends.
export async function checkDailyTimes(
  db: Db,
  mandir: TimesMandir,
  budget: { left: number },
  {
    fetchPages = fetchTimesPages,
    read = readDailyTimes,
    now = new Date(),
    env = process.env,
    onFault = () => {},
  }: {
    fetchPages?: typeof fetchTimesPages;
    read?: typeof readDailyTimes;
    now?: Date;
    env?: Record<string, string | undefined>;
    // Told why, when the AI couldn't be asked.
    onFault?: (fault: AiFault) => void;
  } = {},
): Promise<TimesOutcome> {
  const checked = { times_checked_at: now.toISOString() };
  const done = async (
    outcome: TimesOutcome,
    more: Database["public"]["Tables"]["mandirs"]["Update"] = {},
  ) => {
    await db
      .from("mandirs")
      .update({ ...checked, ...more })
      .eq("id", mandir.id);
    return outcome;
  };

  const pages = await fetchPages(mandir.website);
  if (!pages) return done("unreachable");
  const withTimes = pages.filter((p) => mentionsDailyTimes(p.words));
  if (!withTimes.length) return done("none");
  const words = withTimes
    .map((p) => `[${p.url}]\n${p.words}`)
    .join("\n\n")
    .slice(0, MAX_SENT_CHARS);
  const hash = wordsHash(words);
  if (hash === mandir.times_hash) return done("unchanged");

  const model = pageModel(env);
  // Not checked: tried again once the budget allows.
  if (budget.left < mostOneReadCosts(model)) return "capped";
  const result = await read(words, {
    mandir: `${mandir.name}, ${mandir.town}`,
    url: withTimes[0].url,
    model,
  });
  if (result.usage) {
    const pence = costPence(result.usage);
    budget.left -= pence;
    await db.from("ai_spend").insert({
      job: "daily_times",
      model: result.usage.model.slice(0, 60),
      input_tokens: result.usage.input_tokens,
      output_tokens: result.usage.output_tokens,
      pence,
      at: now.toISOString(),
    });
  }
  // A failed read is tried again next time; a declined one isn't, until
  // the words change.
  if (!result.ok) {
    if (result.fault) onFault(result.fault);
    // The account is stopped, not this website: it keeps its place in the
    // line for when reading starts again.
    if (stopsReading(result.fault)) return "failed";
    return result.error === "failed"
      ? done("failed")
      : done("nothing read", { times_hash: hash });
  }

  const times = cleanTimes(result.times, words);
  if (!times.sessions.length && !times.aartis.length) {
    return done("nothing read", { times_hash: hash });
  }
  // What the page has: an empty part stays as it was, so a read that
  // missed something never takes it off.
  const before = {
    sessions: readSessions(mandir.opening_hours),
    aartis: readAartis(mandir.aarti_times),
  };
  const sessions = times.sessions.length ? times.sessions : before.sessions;
  const aartis = times.aartis.length ? times.aartis : before.aartis;
  const same =
    JSON.stringify(sessions) === JSON.stringify(before.sessions) &&
    JSON.stringify(aartis) === JSON.stringify(before.aartis);
  const outcome = same
    ? "same"
    : mandir.times_from === "website"
      ? "updated"
      : "filled";
  await done(outcome, {
    times_hash: hash,
    ...(same
      ? {}
      : {
          opening_hours: sessions.length ? sessions : null,
          aarti_times: aartis.length ? aartis : null,
          times_from: "website",
          times_url: withTimes[0].url.slice(0, 1000),
        }),
  });
  if (!same) {
    await syncAartiEvents(db, mandir.id, aartis, now);
    // For the committee to see, and undo (decision 0041).
    await db.from("autopilot_actions").insert({
      mandir_id: mandir.id,
      kind: "times",
      title: "Opening and aarti times",
      at: now.toISOString(),
    });
  }
  return outcome;
}

export async function runDailyTimes(
  db: Db,
  {
    budgetMs = 240_000,
    max = TIMES_PER_RUN,
    fetchPages = fetchTimesPages,
    read = readDailyTimes,
    now = new Date(),
    env = process.env,
  }: {
    budgetMs?: number;
    max?: number;
    fetchPages?: typeof fetchTimesPages;
    read?: typeof readDailyTimes;
    now?: Date;
    env?: Record<string, string | undefined>;
  } = {},
) {
  const tally: Record<TimesOutcome, number> & {
    sites: number;
    // Why no mandirs could be looked at, when the list couldn't be read.
    problem?: string;
    // Why the AI couldn't read (lib/ai-fault.ts): when it's the account,
    // no more are tried tonight.
    fault?: AiFault;
  } = {
    sites: 0,
    unreachable: 0,
    none: 0,
    unchanged: 0,
    capped: 0,
    failed: 0,
    "nothing read": 0,
    same: 0,
    filled: 0,
    updated: 0,
  };
  // The mandirs whose pages changed, to refresh.
  const changed: string[] = [];
  // Off without the AI key: nothing can be read.
  if (!posterReadingOn(env)) return { ...tally, changed };
  const started = Date.now();
  // Which may be filled is decided here, not in the query, so that times
  // kept as empty lists count as none.
  const { data, error } = await db
    .from("mandirs")
    .select(
      "id, slug, name, town, website, opening_hours, aarti_times, times_from, times_hash",
    )
    .not("website", "is", null)
    .neq("status", "hidden")
    .order("times_checked_at", { ascending: true, nullsFirst: true })
    .limit(CANDIDATES);
  if (error) {
    console.error("Listing mandirs for their daily times failed", error);
    tally.problem = error.message.slice(0, 200);
  }
  const due = ((data ?? []) as TimesMandir[])
    .filter((m) => m.website.trim() && mayFillTimes(m))
    .slice(0, max);
  const budget = { left: await aiBudgetLeft(db, now) };
  for (const mandir of due) {
    if (Date.now() - started >= budgetMs) break;
    try {
      const outcome = await checkDailyTimes(db, mandir, budget, {
        fetchPages,
        read,
        now,
        env,
        onFault: (fault) => {
          tally.fault = fault;
        },
      });
      tally.sites += 1;
      tally[outcome] += 1;
      if (outcome === "filled" || outcome === "updated") {
        changed.push(mandir.slug);
      }
      if (outcome === "capped" || stopsReading(tally.fault)) break;
    } catch (error) {
      console.error("Looking for a mandir's daily times failed", error);
      tally.failed += 1;
    }
  }
  await db.from("job_runs").insert({ job: "times", summary: tally });
  return { ...tally, changed };
}
