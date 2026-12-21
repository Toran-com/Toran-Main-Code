import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { type AiFault, stopsReading } from "@/lib/ai-fault";
import { readingFor } from "@/lib/ai-lessons";
import { recordSpend } from "@/lib/ai-spend";
import { queueRead } from "@/lib/poster-queue";
import {
  monthStart,
  mostOneReadCosts,
  mostOnePosterCosts,
  pageModel,
  wordsHash,
} from "@/lib/page-text";
import {
  isPosterType,
  MAX_POSTER_BYTES,
  posterReadingOn,
  readPage,
  readPoster,
} from "@/lib/poster-reader";
import {
  checkWebsite,
  fetchDocument,
  type CheckResult,
} from "@/lib/website-check";
import { recordWebsiteCheck } from "@/lib/website-claims";
import { applySync } from "@/lib/website-sync";
import { TRUST_TO_EARN } from "@/lib/website-trust";

// "Connect your website" (decision 0032): a committee presses one button
// and Toran keeps the mandir's page in step with its own website, every
// night, with no keys and no web developer. What the website publishes as
// data (a calendar feed, an events plugin, event markup) goes live
// straight away when the committee says so, as confirmed by the mandir;
// otherwise it waits for them to check. Posters and patrikas on the site
// are read with AI, once each, and always wait to be checked; so are the
// dates a site only writes out on its pages, read again only when the
// page's words change, up to a monthly cap (decision 0037). Sites with
// nothing Toran can read get the forwarding address and a way to ask
// Toran for help instead.

type Db = SupabaseClient<Database>;

// Posters read from one website in one go: each takes a while, and costs.
export const POSTERS_PER_SITE = 2;

export type Connection = {
  mandir_id: string;
  website: string;
  auto_publish: boolean;
  read_posters: boolean;
  // Toran linked it itself, for a mandir with no committee yet (decision
  // 0042): what it puts on isn't confirmed by the mandir.
  linked_by_toran?: boolean;
};

export type ConnectedMandir = {
  id: string;
  slug: string;
  name: string;
  town: string;
};

// What a committee types: their website's address, tidied ("www.x.org"
// becomes "https://www.x.org/"), or null if it isn't one.
export function websiteAddress(value: string): string | null {
  let text = value.trim();
  if (!text || /\s/.test(text) || text.length > 500) return null;
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
  try {
    const url = new URL(text);
    if (url.username || url.password) return null;
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

// A calendar's address rather than a website's: those are read with the
// calendar reader instead ("Your calendar").
export function isCalendarAddress(value: string): boolean {
  return (
    /^webcals?:\/\//i.test(value.trim()) ||
    /calendar\.google\.com|outlook\.(live|office|office365)\.com\/owa\/calendar|\.ics(\?|$)/i.test(
      value,
    )
  );
}

export type SyncSummary = {
  outcome: CheckResult["outcome"];
  // Events the website lists; how many went live, were changed or
  // cancelled to follow it, and how many wait to be checked.
  found: number;
  published: number;
  updated: number;
  cancelled: number;
  queued: number;
  // The read looked wrong, so nothing was cancelled.
  suspicious: boolean;
  // Toran has been right often enough to publish straight away now.
  earned: boolean;
  // Posters and patrikas on the site, and how many were read this time.
  posters: number;
  postersRead: number;
  postersAdded: number;
  // Posters still to read (left for next time).
  postersLeft: FoundDocumentRef[];
  // Pages whose words changed since they were last read with AI.
  textsLeft: PageText[];
  // Adds and changes the database refused, and what it said first
  // (decision 0047).
  failedWrites: number;
  problem?: string;
};

export type PageText = { url: string; words: string; hash: string };

type FoundDocumentRef = { url: string };

// Whether a read looks wrong: the website couldn't be read, or lists far
// fewer events than last time (a broken or rebuilt page). Nothing is
// cancelled on a read like that.
export function looksWrong(
  outcome: CheckResult["outcome"],
  found: number,
  lastFound: number | null,
): boolean {
  const before = lastFound ?? 0;
  if (outcome !== "found") return before > 0;
  return before >= 4 && found < before / 2;
}

// Reads the website once and keeps the page in step with it
// (lib/website-sync.ts): adds, changes and cancels events, queues what
// needs checking, earns trust, and notes how it went on the connection.
// Posters are read separately (readWebsitePosters), so a committee isn't
// kept waiting for them.
export async function syncWebsite(
  db: Db,
  mandir: ConnectedMandir,
  connection: Connection,
  {
    check = checkWebsite,
    now = new Date(),
  }: { check?: typeof checkWebsite; now?: Date } = {},
): Promise<SyncSummary> {
  const result = await check(connection.website, now);
  const { data: before } = await db
    .from("website_connections")
    .select(
      "last_found, last_checked_at, auto_publish, auto_publish_chosen, trust_streak",
    )
    .eq("mandir_id", mandir.id)
    .maybeSingle();
  const suspicious = looksWrong(
    result.outcome,
    result.events.length,
    before?.last_found ?? null,
  );
  const synced = await applySync(db, mandir.id, result.events, {
    autoPublish: connection.auto_publish,
    confirmed: !connection.linked_by_toran,
    suspicious,
    now,
    lastRead: before?.last_checked_at ?? null,
  });
  // The rest waits to be checked, as from any website check.
  const saved = await recordWebsiteCheck(
    db,
    { id: mandir.id, website: connection.website },
    result,
    synced.queued,
  );
  const queued = saved?.added ?? 0;

  // Trust: each event the committee published just as Toran read it
  // counts; one they turned down, or changed, starts the count again.
  let streak = before?.trust_streak ?? 0;
  const { count: rejected } = await db
    .from("event_claims")
    .select("id", { count: "exact", head: true })
    .eq("mandir_id", mandir.id)
    .eq("status", "rejected")
    .filter("proposed->>from", "eq", "website")
    .gt("reviewed_at", before?.last_checked_at ?? "1970-01-01");
  if (rejected || synced.adopted > synced.clean) streak = 0;
  streak += synced.clean;
  const earned =
    !connection.auto_publish &&
    !(before?.auto_publish_chosen ?? false) &&
    streak >= TRUST_TO_EARN;

  const unread = await unreadPosters(db, mandir.id, result.documents);
  const changed = connection.read_posters
    ? await changedTexts(db, mandir.id, result.texts ?? [])
    : [];
  await db
    .from("website_connections")
    .update({
      last_checked_at: now.toISOString(),
      last_outcome: result.outcome,
      last_found: suspicious ? (before?.last_found ?? 0) : result.events.length,
      last_published: synced.created,
      last_updated: synced.updated,
      last_cancelled: synced.cancelled,
      last_queued: queued,
      last_posters: result.documents.length,
      trust_streak: streak,
      ...(suspicious ? { last_suspicious_at: now.toISOString() } : {}),
      ...(earned
        ? { auto_publish: true, auto_publish_earned_at: now.toISOString() }
        : {}),
    })
    .eq("mandir_id", mandir.id);

  return {
    outcome: result.outcome,
    found: result.events.length,
    published: synced.created,
    updated: synced.updated,
    cancelled: synced.cancelled,
    queued,
    suspicious,
    earned,
    posters: result.documents.length,
    postersRead: 0,
    postersAdded: 0,
    postersLeft: connection.read_posters ? unread : [],
    textsLeft: changed,
    failedWrites: synced.failedWrites,
    ...(synced.problem ? { problem: synced.problem } : {}),
  };
}

// The pages whose words aren't the same as when they were last read.
async function changedTexts(
  db: Db,
  mandirId: string,
  texts: { url: string; words: string }[],
): Promise<PageText[]> {
  const hashed = texts
    .filter((t) => t.url.length <= 1000)
    .map((t) => ({ ...t, hash: wordsHash(t.words) }));
  if (!hashed.length) return [];
  const { data } = await db
    .from("website_reads")
    .select("url, text_hash")
    .eq("mandir_id", mandirId)
    .in(
      "url",
      hashed.map((t) => t.url),
    );
  const before = new Map((data ?? []).map((r) => [r.url, r.text_hash]));
  return hashed.filter((t) => before.get(t.url) !== t.hash);
}

// What's left of this month's AI budget, in pence (it can't go below
// nothing).
export async function aiBudgetLeft(db: Db, now = new Date()): Promise<number> {
  const [{ data: budget }, { data: spent }] = await Promise.all([
    db.from("ai_budget").select("monthly_cap_pence").maybeSingle(),
    db.from("ai_spend").select("pence").gte("at", monthStart(now)),
  ]);
  const cap = budget?.monthly_cap_pence ?? 1000;
  const used = (spent ?? []).reduce((sum, r) => sum + Number(r.pence), 0);
  return Math.max(0, cap - used);
}

// Reads the changed pages of one website with AI, while the month's
// budget allows a whole read. What they show waits under "Posters waiting
// for you"; each page's fingerprint is kept, so it's only read again when
// its words change. "budget.left" goes down as it spends. A read the AI
// couldn't do isn't counted as read, and when the account itself is
// stopped (lib/ai-fault.ts), no more are tried.
export async function readWebsiteTexts(
  db: Db,
  mandir: ConnectedMandir,
  texts: PageText[],
  budget: { left: number },
  {
    max = PAGES_PER_SITE_PER_RUN,
    timeLeft = () => true,
    read = readPage,
    now = new Date(),
    env = process.env,
  }: {
    max?: number;
    timeLeft?: () => boolean;
    read?: typeof readPage;
    now?: Date;
    env?: Record<string, string | undefined>;
  } = {},
): Promise<{
  read: number;
  added: number;
  capped: boolean;
  failed: number;
  problem?: string;
  unread: number;
  fault?: AiFault;
}> {
  if (!posterReadingOn(env)) {
    return { read: 0, added: 0, capped: false, failed: 0, unread: 0 };
  }
  const model = pageModel(env);
  let done = 0;
  let added = 0;
  let failed = 0;
  let problem: string | undefined;
  // Reads the AI couldn't do, and why the last of them failed.
  let unread = 0;
  let fault: AiFault | undefined;
  // What the committee's corrections taught, fetched before the first read.
  let reading: Awaited<ReturnType<typeof readingFor>> | undefined;
  for (const text of texts) {
    if (done + unread >= max || !timeLeft()) break;
    if (budget.left < mostOneReadCosts(model)) {
      return {
        read: done,
        added,
        capped: true,
        failed,
        ...(problem ? { problem } : {}),
        unread,
        ...(fault ? { fault } : {}),
      };
    }
    reading ??= await readingFor(db, mandir, now);
    const result = await read(text.words, {
      ...reading.context,
      url: text.url,
      model,
    });
    await recordSpend(db, "page_text", result.usage, budget, now);
    // A failed read is tried again next time; one that worked, or that
    // was declined, isn't, until the page changes.
    if (!result.ok && result.error === "failed") {
      unread += 1;
      fault = result.fault ?? NO_ANSWER;
      if (stopsReading(fault)) break;
      continue;
    }
    done += 1;
    let events = 0;
    if (result.ok) {
      const queued = await queueRead(
        db,
        mandir.id,
        "website",
        result.events,
        text.url.length <= 300 ? text.url : "",
        { lessons: reading.lessons, now, env },
      );
      events = queued.added;
      added += queued.added;
      failed += queued.failed;
      problem ??= queued.problem;
    }
    await db.from("website_reads").upsert({
      mandir_id: mandir.id,
      url: text.url,
      events,
      text_hash: text.hash,
      read_at: now.toISOString(),
    });
  }
  return {
    read: done,
    added,
    capped: false,
    failed,
    ...(problem ? { problem } : {}),
    unread,
    ...(fault ? { fault } : {}),
  };
}

// The AI answered, but not in a way that could be used.
const NO_ANSWER: AiFault = { kind: "answer", said: "" };

// The posters and patrikas not read before.
async function unreadPosters(
  db: Db,
  mandirId: string,
  documents: FoundDocumentRef[],
): Promise<FoundDocumentRef[]> {
  if (!documents.length) return [];
  const { data } = await db
    .from("website_reads")
    .select("url")
    .eq("mandir_id", mandirId)
    .in(
      "url",
      documents.map((d) => d.url),
    );
  const read = new Set((data ?? []).map((r) => r.url));
  return documents.filter((d) => !read.has(d.url) && d.url.length <= 1000);
}

// Reads up to a few of the website's posters and patrikas with AI. What
// they show waits under "Posters waiting for you"; each is read once.
export async function readWebsitePosters(
  db: Db,
  mandir: ConnectedMandir,
  posters: FoundDocumentRef[],
  {
    max = POSTERS_PER_SITE,
    timeLeft = () => true,
    fetchDoc = fetchDocument,
    read = readPoster,
    now = new Date(),
    budget,
  }: {
    max?: number;
    timeLeft?: () => boolean;
    fetchDoc?: typeof fetchDocument;
    read?: typeof readPoster;
    now?: Date;
    // This month's AI budget: no poster is started that might not fit.
    budget?: { left: number };
  } = {},
): Promise<{
  read: number;
  added: number;
  failed: number;
  problem?: string;
  unread: number;
  fault?: AiFault;
  capped?: boolean;
}> {
  if (!posterReadingOn()) return { read: 0, added: 0, failed: 0, unread: 0 };
  const left = budget ?? { left: await aiBudgetLeft(db, now) };
  let capped = false;
  let done = 0;
  let added = 0;
  let failed = 0;
  let problem: string | undefined;
  // Reads the AI couldn't do, and why the last of them failed.
  let unread = 0;
  let fault: AiFault | undefined;
  let reading: Awaited<ReturnType<typeof readingFor>> | undefined;
  for (const poster of posters) {
    if (done + unread >= max || !timeLeft()) break;
    if (left.left < mostOnePosterCosts()) {
      capped = true;
      break;
    }
    const file = await fetchDoc(poster.url, MAX_POSTER_BYTES);
    if (!file.ok || !isPosterType(file.type)) continue;
    reading ??= await readingFor(db, mandir, now);
    const result = await read(
      { data: file.data, type: file.type },
      reading.context,
    );
    await recordSpend(db, "poster", result.usage, left, now);
    // A failed read is tried again next time; one that worked, or that
    // was declined, isn't.
    if (!result.ok && result.error === "failed") {
      unread += 1;
      fault = result.fault ?? NO_ANSWER;
      if (stopsReading(fault)) break;
      continue;
    }
    done += 1;
    let events = 0;
    if (result.ok) {
      const queued = await queueRead(
        db,
        mandir.id,
        "website",
        result.events,
        poster.url.length <= 300 ? poster.url : "",
        { lessons: reading.lessons, now },
      );
      events = queued.added;
      added += queued.added;
      failed += queued.failed;
      problem ??= queued.problem;
    }
    await db
      .from("website_reads")
      .upsert({ mandir_id: mandir.id, url: poster.url, events });
  }
  return {
    read: done,
    added,
    failed,
    ...(problem ? { problem } : {}),
    unread,
    ...(fault ? { fault } : {}),
    ...(capped ? { capped } : {}),
  };
}

// The nightly run over every connected website (/api/cron/websites),
// longest ago first, within the time it has. A few posters in all, so the
// AI bill stays small.
export const SITES_PER_RUN = 40;
export const POSTERS_PER_RUN = 20;
export const PAGES_PER_RUN = 20;
export const PAGES_PER_SITE_PER_RUN = 3;

export async function runWebsiteSync(
  db: Db,
  {
    budgetMs = 240_000,
    check = checkWebsite,
    fetchDoc = fetchDocument,
    read = readPoster,
    readText = readPage,
    now = new Date(),
    env = process.env,
    also = {},
  }: {
    budgetMs?: number;
    check?: typeof checkWebsite;
    fetchDoc?: typeof fetchDocument;
    read?: typeof readPoster;
    readText?: typeof readPage;
    now?: Date;
    env?: Record<string, string | undefined>;
    // More to keep with the run in job_runs: the websites Toran linked
    // first (lib/website-adopt.ts), for the autopilot to report.
    also?: Record<string, unknown>;
  } = {},
) {
  const started = Date.now();
  const timeLeft = () => Date.now() - started < budgetMs;
  await db
    .from("website_reads")
    .delete()
    .lt("read_at", new Date(now.getTime() - 366 * 86_400_000).toISOString());
  const { data } = await db.rpc("website_connections_due", {
    max_sites: SITES_PER_RUN,
  });
  const due = (data ?? []) as (Connection & {
    slug: string;
    name: string;
    town: string;
  })[];
  const tally = {
    sites: 0,
    published: 0,
    queued: 0,
    postersRead: 0,
    postersAdded: 0,
    pagesRead: 0,
    pagesAdded: 0,
    // The month's AI budget ran out before every changed page was read.
    capped: false,
    failed: 0,
    // Events the database refused to add or change, and what it said
    // first: reported every morning, never quiet (decision 0047).
    failedWrites: 0,
    problem: undefined as string | undefined,
    // Posters and pages the AI couldn't read, and why (lib/ai-fault.ts):
    // when it's the account, no more are tried tonight.
    unread: 0,
    fault: undefined as AiFault | undefined,
  };
  // This month's AI budget, spent as pages are read.
  const budget = {
    left: posterReadingOn(env) ? await aiBudgetLeft(db, now) : 0,
  };
  for (const site of due) {
    if (!timeLeft()) break;
    const mandir = {
      id: site.mandir_id,
      slug: site.slug,
      name: site.name,
      town: site.town,
    };
    try {
      const summary = await syncWebsite(db, mandir, site, { check, now });
      tally.sites += 1;
      tally.published += summary.published;
      tally.queued += summary.queued;
      tally.failedWrites += summary.failedWrites;
      tally.problem ??= summary.problem;
      const left = POSTERS_PER_RUN - tally.postersRead;
      if (
        left > 0 &&
        summary.postersLeft.length &&
        !tally.capped &&
        !stopsReading(tally.fault)
      ) {
        const posters = await readWebsitePosters(
          db,
          mandir,
          summary.postersLeft,
          {
            max: Math.min(POSTERS_PER_SITE, left),
            timeLeft,
            fetchDoc,
            read,
            now,
            budget,
          },
        );
        tally.postersRead += posters.read;
        tally.postersAdded += posters.added;
        tally.failedWrites += posters.failed;
        tally.problem ??= posters.problem;
        tally.unread += posters.unread;
        tally.fault = posters.fault ?? tally.fault;
        tally.capped ||= posters.capped ?? false;
      }
      const pagesLeft = PAGES_PER_RUN - tally.pagesRead;
      if (
        pagesLeft > 0 &&
        summary.textsLeft.length &&
        !tally.capped &&
        !stopsReading(tally.fault)
      ) {
        const pages = await readWebsiteTexts(
          db,
          mandir,
          summary.textsLeft,
          budget,
          {
            max: Math.min(PAGES_PER_SITE_PER_RUN, pagesLeft),
            timeLeft,
            read: readText,
            now,
            env,
          },
        );
        tally.pagesRead += pages.read;
        tally.pagesAdded += pages.added;
        tally.failedWrites += pages.failed;
        tally.problem ??= pages.problem;
        tally.capped ||= pages.capped;
        tally.unread += pages.unread;
        tally.fault = pages.fault ?? tally.fault;
      }
    } catch (error) {
      console.error("Reading a connected website failed", error);
      tally.failed += 1;
    }
  }
  await db
    .from("job_runs")
    .insert({ job: "websites", summary: { ...also, ...tally } });
  return tally;
}
