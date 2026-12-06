import type { SupabaseClient } from "@supabase/supabase-js";
import {
  alerts,
  type Alert,
  type FailingSource,
  JOBS,
  jobHealth,
  type JobHealth,
  type JobName,
  type Run,
} from "@/lib/autopilot";
import type { Database } from "@/lib/database.types";
import { mayFillTimes } from "@/lib/daily-times";
import { monthStart } from "@/lib/page-text";

// Everything the autopilot control room (lib/autopilot.ts) judges, read
// from the database: each job's latest run, the sources failing to be
// read, and this month's AI spending. Read as a Toran admin on
// /ops/autopilot, and by Toran itself for the nightly email.

type Db = SupabaseClient<Database>;

export type Autopilot = {
  jobs: JobHealth[];
  failing: FailingSource[];
  spend: { spentPence: number; capPence: number };
  alerts: Alert[];
};

type MandirRef = { id: string; slug: string; name: string; town: string };

export async function latestRun(db: Db, job: string): Promise<Run | null> {
  const { data } = await db
    .from("job_runs")
    .select("ran_at, summary")
    .eq("job", job)
    .order("ran_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

export async function loadAutopilot(
  db: Db,
  now: Date = new Date(),
): Promise<Autopilot> {
  const mandir = "mandir:mandirs!inner (id, slug, name, town, status)";
  const [
    runs,
    connections,
    mandirs,
    sources,
    connected,
    calendars,
    budget,
    spent,
  ] = await Promise.all([
    Promise.all(JOBS.map((j) => latestRun(db, j.name))),
    db
      .from("website_connections")
      .select("mandir_id", { count: "exact", head: true }),
    db
      .from("mandirs")
      .select("website, opening_hours, aarti_times, times_from")
      .not("website", "is", null)
      .neq("status", "hidden"),
    db
      .from("sources")
      .select(`failing_since, last_outcome, ${mandir}`)
      .eq("kind", "crawler") // the nightly website check (lib/website-claims.ts)
      .not("failing_since", "is", null)
      .neq("mandir.status", "hidden"),
    db
      .from("website_connections")
      .select(`failing_since, last_outcome, ${mandir}`)
      .not("failing_since", "is", null)
      .neq("mandir.status", "hidden"),
    db
      .from("mandir_calendars")
      .select(`failing_since, last_outcome, ${mandir}`)
      .not("failing_since", "is", null)
      .neq("mandir.status", "hidden"),
    db.from("ai_budget").select("monthly_cap_pence").maybeSingle(),
    db.from("ai_spend").select("pence").gte("at", monthStart(now)),
  ]);

  const context = {
    connections: connections.count ?? 0,
    mayFill: (mandirs.data ?? []).filter(
      (m) => (m.website ?? "").trim() && mayFillTimes(m),
    ).length,
  };
  const jobs = JOBS.map((job, i) => jobHealth(job, runs[i], context, now));

  const failingOf = (
    kind: FailingSource["kind"],
    rows:
      | {
          failing_since: string | null;
          last_outcome: string | null;
          mandir: MandirRef;
        }[]
      | null,
  ): FailingSource[] =>
    (rows ?? []).flatMap((r) =>
      r.failing_since
        ? [
            {
              kind,
              mandir: {
                id: r.mandir.id,
                slug: r.mandir.slug,
                name: r.mandir.name,
                town: r.mandir.town,
              },
              failingSince: r.failing_since,
              lastOutcome: r.last_outcome,
            },
          ]
        : [],
    );
  const failing = [
    ...failingOf("website", sources.data),
    ...failingOf("connected", connected.data),
    ...failingOf("calendar", calendars.data),
  ].sort((a, b) => a.failingSince.localeCompare(b.failingSince));

  const spend = {
    spentPence: (spent.data ?? []).reduce((sum, r) => sum + Number(r.pence), 0),
    capPence: budget.data?.monthly_cap_pence ?? 1000,
  };
  return { jobs, failing, spend, alerts: alerts(jobs, failing, spend, now) };
}

// When a job last ran, for refusing to start it again straight away.
export async function ranRecently(
  db: Db,
  job: JobName,
  withinMinutes: number,
  now: Date = new Date(),
): Promise<boolean> {
  const run = await latestRun(db, job);
  return (
    !!run && now.getTime() - Date.parse(run.ran_at) < withinMinutes * 60_000
  );
}
