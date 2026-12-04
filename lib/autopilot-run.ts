import type { SupabaseClient } from "@supabase/supabase-js";
import { alertAdmins, alertRecipients } from "@/lib/admin-alerts";
import { alertEmail, readLastLook, shouldEmail } from "@/lib/autopilot";
import { latestRun, loadAutopilot } from "@/lib/autopilot-data";
import type { Database } from "@/lib/database.types";
import { siteUrl } from "@/lib/site";

// The autopilot's nightly look (/api/cron/autopilot, decision 0041), after
// the night's jobs: what needs an admin, emailed to ADMIN_ALERTS_TO when
// something is new, or as a weekly reminder while it lasts. Nothing is
// sent when all is well. Each look is kept in job_runs ("autopilot").

export type LookSummary = {
  alerts: number;
  keys: string[];
  emailed: boolean;
  // When an email last went, carried from look to look.
  emailed_at: string | null;
};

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
  const [state, last] = await Promise.all([
    loadAutopilot(db, now),
    latestRun(db, "autopilot"),
  ]);
  const lastLook = readLastLook(last?.summary);
  let emailed = false;
  if (alertRecipients(env).length && shouldEmail(state.alerts, lastLook, now)) {
    emailed =
      (await alertAdmins(alertEmail(state.alerts, site), env, send)) > 0;
  }
  const summary: LookSummary = {
    alerts: state.alerts.length,
    keys: state.alerts.map((a) => a.key),
    emailed,
    emailed_at: emailed ? now.toISOString() : (lastLook?.emailedAt ?? null),
  };
  await db.from("job_runs").insert({ job: "autopilot", summary });
  return summary;
}
