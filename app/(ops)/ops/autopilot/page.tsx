import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { FigureTile } from "@/components/ops-figures";
import { OpsPage } from "@/components/ops-page";
import { RunJobButton } from "@/components/run-job-button";
import { cardClass, Loading, Notice } from "@/components/ui";
import { alertRecipients } from "@/lib/admin-alerts";
import { requireToranAdmin } from "@/lib/auth";
import {
  daysSince,
  FAILING_DAYS,
  JOBS,
  type JobHealth,
  RUNNABLE,
  SOURCE_LABEL,
} from "@/lib/autopilot";
import { latestRun, loadAutopilot, loadStanding } from "@/lib/autopilot-data";
import { formatEventStart } from "@/lib/format";
import { pageTitle } from "@/lib/site";
import { createSessionClient } from "@/lib/supabase/session";
import { runJobNow } from "./actions";

// The autopilot control room (decision 0041): how each automatic job last
// went, what needs a person, the mandirs whose sources can't be read, and
// a button to run a job again.

export const metadata: Metadata = {
  title: pageTitle("Autopilot · Admin"),
  robots: { index: false },
};

// "Run now" runs a job inside this page's time.
export const maxDuration = 300;

const RAN: Record<string, { tone: "success" | "error"; text: string }> = {
  nightly: { tone: "success", text: "The nightly check has run." },
  websites: { tone: "success", text: "The connected websites have been read." },
  times: { tone: "success", text: "The daily times have been looked at." },
  "too-soon": {
    tone: "error",
    text: "That job ran in the last few minutes, so it wasn't started again. Try again shortly.",
  },
  unavailable: {
    tone: "error",
    text: "The job couldn't start: SUPABASE_SECRET_KEY isn't set.",
  },
};

const STATE: Record<JobHealth["state"], { label: string; className: string }> =
  {
    ok: { label: "Running", className: "bg-peacock/10 text-peacock" },
    warning: {
      label: "Needs a look",
      className: "bg-marigold/15 text-marigold-ink",
    },
    late: { label: "Stopped", className: "bg-kumkum/10 text-kumkum" },
    never: { label: "Not run yet", className: "bg-sunk text-muted" },
  };

export default function AutopilotPage(props: PageProps<"/ops/autopilot">) {
  return (
    <OpsPage
      title="Autopilot"
      intro="Everything Toran updates by itself: how each job last went, what needs you, and mandirs whose websites or calendars can't be read."
    >
      <Suspense fallback={<Loading />}>
        <Autopilot {...props} />
      </Suspense>
    </OpsPage>
  );
}

async function Autopilot({ searchParams }: PageProps<"/ops/autopilot">) {
  await requireToranAdmin("/ops/autopilot");
  await connection();
  const query = await searchParams;
  const ran = RAN[String(query.ran ?? "")];
  const supabase = await createSessionClient();
  if (!supabase) {
    return <Notice tone="error">Couldn&apos;t load the autopilot.</Notice>;
  }
  const now = new Date();
  const [state, look, standing] = await Promise.all([
    loadAutopilot(supabase, now),
    latestRun(supabase, "autopilot"),
    loadStanding(supabase, now),
  ]);
  const waiting =
    standing.waiting.website + standing.waiting.ai + standing.waiting.people;
  const lookEmailed =
    !!look?.summary &&
    typeof look.summary === "object" &&
    (look.summary as { emailed?: unknown }).emailed === true;
  const recipients = alertRecipients().length;
  const pounds = (pence: number) => `£${(pence / 100).toFixed(2)}`;

  return (
    <>
      {ran && <Notice tone={ran.tone}>{ran.text}</Notice>}

      {/* What families find, read from the events and the queue
          themselves (decision 0048). */}
      <section aria-labelledby="stands" className="flex flex-col gap-3">
        <h2 id="stands" className="text-2xl font-bold">
          Where Toran stands
        </h2>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <FigureTile
            label="Mandirs with a timed event"
            value={`${standing.withEvents} of ${standing.mandirs}`}
          />
          <FigureTile
            label="Upcoming events with a time"
            value={standing.events}
            note={`${standing.dateOnly} more with only a date`}
          />
          <FigureTile
            label="Went live in the last day"
            value={standing.found + standing.byPeople}
            note={`${standing.found} found by Toran, ${standing.byPeople} by people`}
          />
          <FigureTile
            label="Waiting for a person"
            value={waiting}
            note={`${standing.waiting.website} from websites, ${standing.waiting.ai} read by AI, ${standing.waiting.people} sent in`}
          />
        </dl>
      </section>

      <section aria-labelledby="needs-you" className="flex flex-col gap-3">
        <h2 id="needs-you" className="text-2xl font-bold">
          Needs you
        </h2>
        {state.alerts.length ? (
          <ul className="flex flex-col gap-2">
            {state.alerts.map((a) => (
              <li
                key={a.key}
                className="border-kumkum/30 bg-kumkum/5 rounded-2xl border px-5 py-3"
              >
                {a.text}{" "}
                <Link href={a.link} className="font-semibold underline">
                  Open
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Notice tone="success">
            Nothing needs you: every job ran and did its work.
          </Notice>
        )}
        <p className="text-muted text-base">
          {recipients
            ? `Every morning after the night's jobs, Toran emails ${recipients === 1 ? "the admin address" : `the ${recipients} admin addresses`} what it did by itself and anything that needs you.`
            : "Nothing is emailed: set ADMIN_ALERTS_TO in Vercel to get a report every morning."}
          {look &&
            ` Last looked ${formatEventStart(look.ran_at, false)}${lookEmailed ? ", and emailed" : ""}.`}
        </p>
      </section>

      <section aria-labelledby="jobs" id="jobs" className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold">Automatic jobs</h2>
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {state.jobs.map((j) => (
            <li
              key={j.job.name}
              className={`${cardClass} flex flex-col gap-2 p-5`}
              aria-labelledby={`job-${j.job.name}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id={`job-${j.job.name}`} className="text-xl font-bold">
                  {j.job.label}
                </h3>
                <span
                  className={`rounded-full px-3 py-0.5 text-base font-semibold ${STATE[j.state].className}`}
                >
                  {STATE[j.state].label}
                </span>
              </div>
              <p className="text-muted text-base">{j.job.does}</p>
              <p>
                {j.ranAt && (
                  <span className="font-semibold">
                    Last ran {formatEventStart(j.ranAt, false)}.{" "}
                  </span>
                )}
                {j.did}
              </p>
              {j.warnings.length > 0 && (
                <ul className="text-marigold-ink flex list-disc flex-col gap-1 pl-5">
                  {j.warnings.map((w) => (
                    <li key={w.code}>{w.text}</li>
                  ))}
                </ul>
              )}
              {RUNNABLE.includes(j.job.name) && (
                <form action={runJobNow} className="mt-auto pt-2">
                  <input type="hidden" name="job" value={j.job.name} />
                  <RunJobButton label={j.job.label.toLowerCase()} />
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <FigureTile
          label="AI reading this month"
          value={pounds(state.spend.spentPence)}
          note={`of the ${pounds(state.spend.capPence)} limit (change it on Websites)`}
        />
        <FigureTile
          label="Sources not readable"
          value={state.failing.length}
          note={`Websites and calendars failing; a person is asked after ${FAILING_DAYS} days`}
        />
      </dl>

      <section aria-labelledby="failing" className="flex flex-col gap-3">
        <h2 id="failing" className="text-2xl font-bold">
          Websites and calendars Toran can&apos;t read
        </h2>
        {state.failing.length ? (
          <ul className="flex flex-col gap-2">
            {state.failing.map((s) => {
              const days = daysSince(s.failingSince, now);
              return (
                <li
                  key={`${s.kind}-${s.mandir.id}`}
                  className={`${cardClass} flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3`}
                >
                  <span>
                    <Link
                      href={`/ops/mandirs/${s.mandir.slug}`}
                      className="font-semibold underline"
                    >
                      {s.mandir.name}, {s.mandir.town}
                    </Link>{" "}
                    <span className="text-muted">
                      · {SOURCE_LABEL[s.kind]}
                      {s.lastOutcome === "blocked"
                        ? " · blocks Toran"
                        : " · couldn't be reached"}
                    </span>
                  </span>
                  <span
                    className={
                      days >= FAILING_DAYS
                        ? "text-kumkum font-semibold"
                        : "text-muted"
                    }
                  >
                    {days < 1
                      ? "Since today"
                      : `For ${days} ${days === 1 ? "day" : "days"}`}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-muted">
            Every website and calendar Toran reads could be read last time.
          </p>
        )}
      </section>

      <p className="text-muted text-base">
        {JOBS.length} jobs are watched. Each one&apos;s full record is in
        Supabase&apos;s job_runs table.
      </p>
    </>
  );
}
