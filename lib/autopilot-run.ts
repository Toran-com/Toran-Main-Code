import type { SupabaseClient } from "@supabase/supabase-js";
import { alertAdmins, alertRecipients } from "@/lib/admin-alerts";
import { morningEmail, readNight, type Standing } from "@/lib/autopilot";
import { loadAutopilot, loadStanding } from "@/lib/autopilot-data";
import type { Database } from "@/lib/database.types";
import { siteUrl } from "@/lib/site";

// The autopilot's morning look (/api/cron/autopilot, decision 0041), after
// the night's jobs: what Toran did by itself in the last day, how each job
// went and what needs an admin, emailed to ADMIN_ALERTS_TO every morning.
// Each look is kept in job_runs ("autopilot").

export type LookSummary = {
  alerts: number;
  keys: string[];
  emailed: boolean;
  added: number;
  // Where Toran stands (decision 0048): kept each morning, so it can be
  // followed over time.
  standing?: Standing;
};

const DAY_MS = 24 * 3_600_000;
// Events people put on themselves, as against those Toran found.
const BY_PEOPLE = ["mandir", "visitor"];

export async function runAutopilot(
  db: SupabaseClient<Database>,
  {
    now = new Date(),
    env = process.env,
    send = fetch,
    site = siteUrl(),
  }: {
    now?: Date;
    env?: Record<string, string | undefined>;
    send?: typeof fetch;
    site?: string;
  } = {},
): Promise<LookSummary> {
  const since = new Date(now.getTime() - DAY_MS).toISOString();
  const [state, websiteRuns, actions, people, standing] = await Promise.all([
    loadAutopilot(db, now),
    db
      .from("job_runs")
      .select("ran_at, summary")
      .eq("job", "websites")
      .gte("ran_at", since)
      .order("ran_at", { ascending: false })
      .limit(10),
    db.from("autopilot_actions").select("kind").gte("at", since).limit(5000),
    db
      .from("events")
      .select("id", { count: "exact", head: true })
      .gte("created_at", since)
      .in("origin", BY_PEOPLE)
      .neq("status", "removed"),
    loadStanding(db, now),
  ]);
  const kinds = (actions.data ?? []).reduce<Record<string, number>>(
    (t, r) => ({ ...t, [r.kind]: (t[r.kind] ?? 0) + 1 }),
    {},
  );
  const night = readNight(websiteRuns.data ?? [], kinds, people.count ?? 0);
  let emailed = false;
  if (alertRecipients(env).length) {
    const email = morningEmail(
      {
        night,
        jobs: state.jobs,
        list: state.alerts,
        spend: state.spend,
        standing,
      },
      site,
    );
    emailed = (await alertAdmins(email, env, send)) > 0;
  }
  const summary: LookSummary = {
    alerts: state.alerts.length,
    keys: state.alerts.map((a) => a.key),
    emailed,
    added: night.added,
    standing,
  };
  await db.from("job_runs").insert({ job: "autopilot", summary });
  return summary;
}
