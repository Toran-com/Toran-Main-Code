import { FAULT_WORDS, type AiFaultKind } from "@/lib/ai-fault";

// The autopilot control room (decision 0041): Toran updates mandirs' pages
// by itself every night, so it has to notice when that goes wrong and say
// so, rather than leave a job that ran and did nothing to be found by
// chance. From each job's latest run (job_runs), this works out how it
// went in plain words and what needs an admin; the morning look
// (/api/cron/autopilot) emails them that, and /ops/autopilot shows it.
// Pure, so every rule is tested on its own.

export type JobName =
  | "nightly"
  | "websites"
  | "times"
  | "weekly"
  | "committee-digest"
  | "seva-roundup"
  | "push";

export type Job = {
  name: JobName;
  label: string;
  does: string;
  // How often it runs, and whether it keeps mandirs' pages up to date by
  // itself (those are expected to have run; the rest may not be set up).
  everyHours: number;
  updatesPages: boolean;
};

export const JOBS: readonly Job[] = [
  {
    name: "nightly",
    label: "Nightly check",
    does: "Reads mandirs' own calendars, checks a dozen mandirs' websites for events, and tidies up.",
    everyHours: 24,
    updatesPages: true,
  },
  {
    name: "websites",
    label: "Connected websites",
    does: "Reads every website a committee connected: new events, changes, cancellations and posters.",
    everyHours: 24,
    updatesPages: true,
  },
  {
    name: "times",
    label: "Daily times",
    does: "Takes mandirs' opening and aarti times from their own websites.",
    everyHours: 24,
    updatesPages: true,
  },
  {
    name: "weekly",
    label: "Weekly email to families",
    does: "Sends families what's on near them.",
    everyHours: 24 * 7,
    updatesPages: false,
  },
  {
    name: "committee-digest",
    label: "Weekly email to committees",
    does: "Sends each committee its week on Toran.",
    everyHours: 24 * 7,
    updatesPages: false,
  },
  {
    name: "seva-roundup",
    label: "Seva round-up",
    does: "Tells committees who has taken seva places.",
    everyHours: 24,
    updatesPages: false,
  },
  {
    name: "push",
    label: "Phone notifications",
    does: "Tells families about new events at mandirs they follow.",
    everyHours: 24,
    updatesPages: false,
  },
];

// The jobs an admin can start from /ops/autopilot.
export const RUNNABLE: readonly JobName[] = ["nightly", "websites", "times"];

// How late a job may be before it counts as stopped: a run is sometimes
// started later in the hour, or takes a while.
export const GRACE_HOURS = 12;

export type Run = { ran_at: string; summary: unknown };

export type Warning = { code: string; text: string };

export type JobHealth = {
  job: Job;
  state: "ok" | "warning" | "late" | "never";
  ranAt: string | null;
  // What it did, in a sentence.
  did: string;
  warnings: Warning[];
};

// What the latest runs are judged against: how many websites are
// connected, and how many mandirs have a website and no times.
export type Context = { connections: number; mayFill: number };

type Summary = Record<string, unknown>;
const num = (s: Summary, key: string) =>
  typeof s[key] === "number" ? (s[key] as number) : 0;
const text = (s: Summary, key: string) =>
  typeof s[key] === "string" ? (s[key] as string) : "";
const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;
const BUDGET =
  "This month's AI budget ran out before everything was read: raise it on /ops/websites, or it goes on next month.";

// The AI couldn't read: the account being stopped is said however few reads
// it stopped (none are tried after the first), anything else only when it
// was most of them, since one odd page is normal (decision 0051).
const AI_STOPPED = "ai-stopped";
function aiWarnings(
  s: Summary,
  unread: number,
  tried: number,
  what: string,
): Warning[] {
  const fault = (s.fault ?? {}) as Summary;
  const kind = text(fault, "kind") as AiFaultKind;
  const words = FAULT_WORDS[kind];
  if (["credit", "limit", "key", "model"].includes(kind)) {
    return [
      {
        code: AI_STOPPED,
        text: `AI reading has stopped: ${words}. Until then, no new posters, pages or daily times are read.`,
      },
    ];
  }
  if (unread < 2 || unread * 2 < tried) return [];
  const said = kind === "request" ? text(fault, "said") : "";
  return [
    {
      code: "failed-ai",
      text: `The AI couldn't read ${unread} of the ${what}${words ? `: ${words}` : ""}${said ? ` (“${said}”)` : ""}.`,
    },
  ];
}

function nightly(s: Summary): { did: string; warnings: Warning[] } {
  const part = (key: string) => (s[key] ?? {}) as Summary;
  const websites = part("websites");
  const calendars = part("calendars");
  const failed = num(websites, "failed") + num(calendars, "failed");
  const warnings: Warning[] = [];
  if (s.retention === null) {
    warnings.push({
      code: "cleanup",
      text: "The clean-up of old records failed.",
    });
  }
  if (failed) {
    warnings.push({
      code: "unsaved",
      text: `${plural(failed, "calendar or website", "calendars or websites")} read couldn't be saved.`,
    });
  }
  const did = [
    `Read ${plural(num(calendars, "checked"), "calendar")} and checked ${plural(num(websites, "checked"), "website")}`,
    `${plural(num(websites, "added") + num(calendars, "added"), "new event")} to check`,
    ...(num(s, "aarti") ? [`${plural(num(s, "aarti"), "aarti")} renewed`] : []),
  ].join(", ");
  return { did: `${did}.`, warnings };
}

function websites(
  s: Summary,
  context: Context,
): { did: string; warnings: Warning[] } {
  const sites = num(s, "sites");
  const warnings: Warning[] = [];
  if (!sites && context.connections) {
    warnings.push({
      code: "none",
      text: `Read no websites, though ${context.connections} ${context.connections === 1 ? "is" : "are"} connected.`,
    });
  }
  if (num(s, "failed")) {
    warnings.push({
      code: "failed",
      text: `${plural(num(s, "failed"), "connected website")} couldn't be read.`,
    });
  }
  const linked = (s.linked ?? {}) as Summary;
  if (text(linked, "problem")) {
    warnings.push({
      code: "linking",
      text: `Couldn't link mandirs' websites: ${text(linked, "problem")}`,
    });
  }
  // The database refusing what the job adds or changes, in the sync or in
  // publishing what waits (decision 0047): said first thing, with what the
  // database said, so a night that saves nothing is never quiet again.
  const fromQueue = (s.fromQueue ?? {}) as Summary;
  const refused = num(s, "failedWrites") + num(fromQueue, "failed");
  if (refused) {
    warnings.push({
      code: "refused",
      text: `The database refused ${plural(refused, "event")} Toran tried to add or change: ${text(s, "problem") || text(fromQueue, "problem") || "no reason given"}`,
    });
  }
  if (s.capped === true) warnings.push({ code: "budget", text: BUDGET });
  const unread = num(s, "unread");
  const tried = unread + num(s, "postersRead") + num(s, "pagesRead");
  warnings.push(
    ...aiWarnings(
      s,
      unread,
      tried,
      plural(tried, "poster or page", "posters and pages"),
    ),
  );
  const did = [
    `Read ${plural(sites, "connected website")}`,
    `${plural(num(s, "published"), "event")} added`,
    `${num(s, "queued")} waiting to be checked`,
    ...(num(s, "postersRead")
      ? [`${plural(num(s, "postersRead"), "poster")} read`]
      : []),
    ...(num(s, "pagesRead")
      ? [`${plural(num(s, "pagesRead"), "page")} read`]
      : []),
  ].join(", ");
  return { did: `${did}.`, warnings };
}

function times(
  s: Summary,
  context: Context,
): { did: string; warnings: Warning[] } {
  const sites = num(s, "sites");
  const failed = num(s, "failed");
  const warnings: Warning[] = [];
  if (text(s, "problem")) {
    warnings.push({
      code: "problem",
      text: `Couldn't list the mandirs to look at: ${text(s, "problem")}`,
    });
  } else if (!sites && context.mayFill) {
    warnings.push({
      code: "none",
      text: `Looked at no mandirs, though ${plural(context.mayFill, "mandir has", "mandirs have")} a website and no times.`,
    });
  }
  warnings.push(
    ...aiWarnings(s, failed, sites, `${plural(sites, "website")} it looked at`),
  );
  if (num(s, "capped")) warnings.push({ code: "budget", text: BUDGET });
  const did = [
    `Looked at ${plural(sites, "mandir's website", "mandirs' websites")}`,
    `${num(s, "filled")} filled`,
    `${num(s, "updated")} updated`,
    ...(num(s, "none") ? [`${num(s, "none")} give no times`] : []),
    ...(num(s, "unreachable")
      ? [`${num(s, "unreachable")} couldn't be reached`]
      : []),
  ].join(", ");
  return { did: `${did}.`, warnings };
}

// The emails and notifications: what they sent, and whether any failed.
function sending(s: Summary): { did: string; warnings: Warning[] } {
  const warnings: Warning[] = [];
  if (text(s, "error"))
    warnings.push({ code: "error", text: text(s, "error") });
  if (num(s, "failed")) {
    warnings.push({
      code: "failed",
      text: `${plural(num(s, "failed"), "message")} couldn't be sent.`,
    });
  }
  return { did: `Sent ${plural(num(s, "sent"), "message")}.`, warnings };
}

export function jobHealth(
  job: Job,
  run: Run | null,
  context: Context,
  now: Date = new Date(),
): JobHealth {
  if (!run) {
    return {
      job,
      state: "never",
      ranAt: null,
      did: "Hasn't run yet.",
      warnings: [],
    };
  }
  const s = (
    run.summary && typeof run.summary === "object" ? run.summary : {}
  ) as Summary;
  const { did, warnings } =
    job.name === "nightly"
      ? nightly(s)
      : job.name === "websites"
        ? websites(s, context)
        : job.name === "times"
          ? times(s, context)
          : sending(s);
  const hours = (now.getTime() - Date.parse(run.ran_at)) / 3_600_000;
  const state =
    hours > job.everyHours + GRACE_HOURS
      ? "late"
      : warnings.length
        ? "warning"
        : "ok";
  return { job, state, ranAt: run.ran_at, did, warnings };
}

// ---- Mandirs' sources ---------------------------------------------------------

export type SourceKind = "website" | "connected" | "calendar";

export const SOURCE_LABEL: Record<SourceKind, string> = {
  website: "Website",
  connected: "Connected website",
  calendar: "Events calendar",
};

export type FailingSource = {
  kind: SourceKind;
  mandir: { id: string; slug: string; name: string; town: string };
  failingSince: string;
  lastOutcome: string | null;
};

// A source that has failed every night for this long needs a person: the
// website has moved, closed or started blocking Toran.
export const FAILING_DAYS = 7;

export const daysSince = (since: string, now: Date) =>
  Math.floor((now.getTime() - Date.parse(since)) / 86_400_000);

// The sources failing long enough to need a person, longest first.
export function longFailing(
  sources: readonly FailingSource[],
  now: Date = new Date(),
): FailingSource[] {
  // A mandir's website read as Toran's check and as a connected website is
  // one website: said once, not twice (both are read from one address).
  const seen = new Set<string>();
  return sources
    .filter((s) => daysSince(s.failingSince, now) >= FAILING_DAYS)
    .sort((a, b) => a.failingSince.localeCompare(b.failingSince))
    .filter((s) => {
      const key = `${s.kind === "calendar" ? "calendar" : "website"}:${s.mandir.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

// ---- What needs an admin --------------------------------------------------

export type Alert = { key: string; text: string; link: string };

// AI spending this close to the month's limit is worth knowing about.
export const SPEND_WARN_SHARE = 0.8;

const pounds = (pence: number) => `£${(pence / 100).toFixed(2)}`;

export function alerts(
  jobs: readonly JobHealth[],
  failing: readonly FailingSource[],
  spend: { spentPence: number; capPence: number },
  now: Date = new Date(),
): Alert[] {
  const out: Alert[] = [];
  // The AI account being stopped stops every job's reading: said once, and
  // first.
  const stopped = jobs
    .flatMap((j) => j.warnings)
    .find((w) => w.code === AI_STOPPED);
  if (stopped) {
    out.push({
      key: AI_STOPPED,
      text: stopped.text,
      link: "/ops/autopilot#jobs",
    });
  }
  for (const j of jobs) {
    // A job that updates pages should have run; the others may simply
    // not be set up yet.
    if (j.state === "never" && j.job.updatesPages) {
      out.push({
        key: `never:${j.job.name}`,
        text: `${j.job.label} hasn't run yet. Check Vercel's Cron Jobs page.`,
        link: "/ops/autopilot#jobs",
      });
    } else if (j.state === "late") {
      out.push({
        key: `late:${j.job.name}`,
        text: `${j.job.label} has stopped: it last ran ${plural(Math.max(1, daysSince(j.ranAt!, now)), "day")} ago.`,
        link: "/ops/autopilot#jobs",
      });
    }
    for (const w of j.warnings) {
      if (w.code === AI_STOPPED) continue;
      out.push({
        key: `${j.job.name}:${w.code}`,
        text: `${j.job.label}: ${w.text}`,
        link: "/ops/autopilot#jobs",
      });
    }
  }
  if (
    spend.capPence > 0 &&
    spend.spentPence >= spend.capPence * SPEND_WARN_SHARE
  ) {
    out.push({
      key: "spend",
      text: `AI reading has used ${pounds(spend.spentPence)} of its ${pounds(spend.capPence)} limit this month. When it's used up, reading stops until next month.`,
      link: "/ops/websites",
    });
  }
  for (const s of longFailing(failing, now)) {
    out.push({
      key: `source:${s.kind}:${s.mandir.id}`,
      text: `${s.mandir.name}, ${s.mandir.town}: its ${s.kind === "calendar" ? "events calendar" : "website"} hasn't been readable for ${daysSince(s.failingSince, now)} days${s.lastOutcome === "blocked" ? " (it blocks Toran)" : ""}. It may have moved.`,
      link: `/ops/mandirs/${s.mandir.slug}`,
    });
  }
  return out;
}

// ---- Where Toran stands ----------------------------------------------------

// What families find, rather than what the jobs did: how many mandirs have
// something coming up, what went live in the last day and who put it
// there, and what waits for a person. Read from the events and the queue
// themselves, so it can't say "0 added" while nothing reaches the site, or
// the reverse (decision 0048).
export type Standing = {
  // Mandirs families can see, and those with an upcoming event people can
  // go to: one that says what time it starts.
  mandirs: number;
  withEvents: number;
  // Upcoming events with a time, a repeating one once.
  events: number;
  // Festival names and calendar days with only a date ("Holi", "Purnima"),
  // counted apart: they made coverage look half as good again as it is.
  dateOnly: number;
  // Went live in the last day: found by Toran (a website, a poster, a
  // page), and added by mandirs and visitors themselves.
  found: number;
  byPeople: number;
  // Waiting in the review queue: from websites' data, read by the AI, and
  // sent by people (posters, messages, visitors).
  waiting: { website: number; ai: number; people: number };
};

// Where an event came from, for "went live": Toran's finding, or people.
export const FOUND_ORIGINS = ["website", "poster"] as const;
export const PEOPLE_ORIGINS = ["mandir", "visitor", "api"] as const;

// Which pile a waiting queue item is in.
export function waitingKind(proposed: unknown): "website" | "ai" | "people" {
  const p = (proposed ?? {}) as Record<string, unknown>;
  if (p.read === "machine") return "ai";
  return p.from === "website" ? "website" : "people";
}

export function standingLines(st: Standing): string[] {
  const waiting = st.waiting.website + st.waiting.ai + st.waiting.people;
  const parts = [
    st.waiting.website ? `${st.waiting.website} from websites` : "",
    st.waiting.ai ? `${st.waiting.ai} read by AI` : "",
    st.waiting.people ? `${st.waiting.people} sent by people` : "",
  ].filter(Boolean);
  return [
    `${st.withEvents} of ${st.mandirs} mandirs have an event with a time coming up (${plural(st.events, "event")} in all${st.dateOnly ? `, and ${st.dateOnly} listed with only a date` : ""}).`,
    `${plural(st.found, "event")} Toran found went live in the last day${st.byPeople ? `, and mandirs and visitors added ${st.byPeople}` : ""}.`,
    waiting
      ? `${plural(waiting, "event")} waiting for a person in the review queue (${parts.join(", ")}).`
      : "Nothing waiting in the review queue.",
  ];
}

// ---- The morning report ---------------------------------------------------

// What the night's jobs did over the last day, added up: the website job
// runs twice a night, so both runs count.
export type Night = {
  sites: number;
  linked: number;
  added: number;
  changed: number;
  cancelled: number;
  // Events read off posters and pages by Toran's AI (decision 0038).
  fromPosters: number;
  // Website events that were waiting in the review queue, published.
  fromQueue: number;
  times: number;
  queued: number;
  byPeople: number;
  failed: number;
};

const count = (s: Summary, key: string) => num(s, key);

// The website job's runs over the last day, and what the autopilot logged
// (autopilot_actions), into one night's figures.
export function readNight(
  websiteRuns: readonly Run[],
  actions: Record<string, number>,
  byPeople: number,
): Night {
  const runs = websiteRuns.map(
    (r) =>
      (r.summary && typeof r.summary === "object" ? r.summary : {}) as Summary,
  );
  // The latest run says what's still waiting; the others were before it.
  const latest = runs[0] ?? {};
  return {
    sites: runs.reduce((n, s) => n + count(s, "sites"), 0),
    linked: runs.reduce(
      (n, s) => n + count((s.linked ?? {}) as Summary, "added"),
      0,
    ),
    added: actions.added ?? 0,
    changed: actions.changed ?? 0,
    cancelled: actions.cancelled ?? 0,
    fromQueue: runs.reduce(
      (n, s) => n + count((s.fromQueue ?? {}) as Summary, "published"),
      0,
    ),
    fromPosters: runs.reduce(
      (n, s) => n + count(s, "postersAdded") + count(s, "pagesAdded"),
      0,
    ),
    times: actions.times ?? 0,
    queued: count(latest, "queued"),
    byPeople,
    failed: runs.reduce((n, s) => n + count(s, "failed"), 0),
  };
}

const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const FONT =
  "font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1b1a2c";

const STATE_WORD: Record<JobHealth["state"], string> = {
  ok: "Ran",
  warning: "Ran, with a problem",
  late: "Stopped",
  never: "Hasn't run",
};

// Every morning, after the night's jobs: what Toran did by itself, how
// each job that updates pages went, and what needs a person. Sent every
// day, so a quiet night is seen to be quiet rather than guessed at.
export function morningEmail(
  {
    night,
    jobs,
    list,
    spend,
    standing,
  }: {
    night: Night;
    jobs: readonly JobHealth[];
    list: readonly Alert[];
    spend: { spentPence: number; capPence: number };
    // Where Toran stands (decision 0048): leads the email when given.
    standing?: Standing;
  },
  site: string,
): { subject: string; text: string; html: string } {
  const page = `${site}/ops/autopilot`;
  const needs = list.length
    ? `${plural(list.length, "thing needs", "things need")} you`
    : "nothing needs you";
  const subject = standing
    ? `Toran: ${plural(standing.found, "event")} went live, ${standing.withEvents} of ${standing.mandirs} mandirs have events, ${needs}`
    : `Toran last night: ${plural(night.added, "event")} added, ${needs}`;
  const stands = standing ? standingLines(standing) : [];
  const did = [
    `Read ${plural(night.sites, "mandir website")}${night.linked ? ` (${plural(night.linked, "new one")} linked)` : ""}.`,
    `Added ${plural(night.added, "event")}, changed ${night.changed} and cancelled ${night.cancelled}, to follow mandirs' websites.`,
    ...(night.fromQueue
      ? [
          `Published ${plural(night.fromQueue, "event")} that ${night.fromQueue === 1 ? "was" : "were"} waiting in the review queue.`,
        ]
      : []),
    ...(night.fromPosters
      ? [
          `Read ${plural(night.fromPosters, "event")} off mandirs' posters and pages; each goes on once it passes Toran's checks.`,
        ]
      : []),
    ...(night.times
      ? [
          `Took daily times from ${plural(night.times, "mandir's website", "mandirs' websites")}.`,
        ]
      : []),
    ...(night.queued
      ? [`${plural(night.queued, "event")} found but waiting to be checked.`]
      : []),
    ...(night.byPeople
      ? [`People added ${plural(night.byPeople, "event")} themselves.`]
      : []),
  ];
  const shown = jobs.filter((j) => j.job.updatesPages);
  const jobLines = shown.map(
    (j) => `${j.job.label}: ${STATE_WORD[j.state]}. ${j.did}`,
  );
  const money = `AI reading this month: ${pounds(spend.spentPence)} of ${pounds(spend.capPence)}.`;
  return {
    subject,
    text: [
      ...(stands.length
        ? ["Where Toran stands:", stands.map((d) => `- ${d}`).join("\n")]
        : []),
      "What Toran did by itself in the last day:",
      did.map((d) => `- ${d}`).join("\n"),
      "The night's jobs:",
      jobLines.map((d) => `- ${d}`).join("\n"),
      list.length ? "Needs you:" : "Nothing needs you.",
      ...(list.length
        ? [list.map((a) => `- ${a.text}\n  ${site}${a.link}`).join("\n")]
        : []),
      money,
      `Everything, and buttons to run a job again:\n${page}`,
    ].join("\n\n"),
    html: [
      `<div style="${FONT}">`,
      ...(stands.length
        ? [
            "<p><strong>Where Toran stands</strong></p>",
            "<ul>",
            ...stands.map((d) => `<li>${escape(d)}</li>`),
            "</ul>",
          ]
        : []),
      "<p><strong>What Toran did by itself in the last day</strong></p>",
      "<ul>",
      ...did.map((d) => `<li>${escape(d)}</li>`),
      "</ul>",
      "<p><strong>The night's jobs</strong></p>",
      "<ul>",
      ...shown.map(
        (j) =>
          `<li><strong>${escape(j.job.label)}</strong>: ${escape(STATE_WORD[j.state])}. ${escape(j.did)}</li>`,
      ),
      "</ul>",
      list.length
        ? `<p><strong>${escape(plural(list.length, "thing needs", "things need"))} you</strong></p>`
        : "<p>Nothing needs you.</p>",
      ...(list.length
        ? [
            "<ul>",
            ...list.map(
              (a) =>
                `<li style="margin-bottom:8px">${escape(a.text)} <a href="${escape(site + a.link)}" style="color:#0b6b68">Open</a></li>`,
            ),
            "</ul>",
          ]
        : []),
      `<p>${escape(money)}</p>`,
      `<p><a href="${escape(page)}" style="color:#0b6b68;font-weight:bold">Open the autopilot page</a></p>`,
      "</div>",
    ].join("\n"),
  };
}
