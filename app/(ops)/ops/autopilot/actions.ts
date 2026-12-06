"use server";

import { revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireToranAdmin } from "@/lib/auth";
import { type JobName, RUNNABLE } from "@/lib/autopilot";
import { ranRecently } from "@/lib/autopilot-data";
import { runDailyTimes } from "@/lib/daily-times-run";
import { runNightly } from "@/lib/nightly";
import { createRobotClient } from "@/lib/supabase/robot";
import { runWebsitesNight } from "@/lib/website-adopt";

// "Run now" on /ops/autopilot (decision 0041): a Toran admin starts one of
// the jobs that keep mandirs' pages up to date, as the nightly schedule
// would, without going into Vercel. Not again within a few minutes of its
// last run, so a double press doesn't read every website twice.

const RUN_GAP_MINUTES = 10;

// Each job stops starting new work after this long, to finish within the
// page's time limit (maxDuration in page.tsx).
const BUDGET_MS = 200_000;

export async function runJobNow(formData: FormData) {
  await requireToranAdmin("/ops/autopilot");
  const job = String(formData.get("job") ?? "") as JobName;
  if (!RUNNABLE.includes(job)) redirect("/ops/autopilot");
  const db = createRobotClient();
  if (!db) redirect("/ops/autopilot?ran=unavailable");
  if (await ranRecently(db, job, RUN_GAP_MINUTES)) {
    redirect(`/ops/autopilot?ran=too-soon&job=${job}`);
  }
  if (job === "nightly") {
    await runNightly(db);
  } else if (job === "websites") {
    await runWebsitesNight(db, { budgetMs: BUDGET_MS });
  } else {
    const result = await runDailyTimes(db, { budgetMs: BUDGET_MS });
    for (const slug of result.changed) {
      revalidateTag(`mandir:${slug}`, { expire: 0 });
    }
  }
  // What it added or changed shows straight away.
  revalidateTag("events", { expire: 0 });
  revalidateTag("mandirs", { expire: 0 });
  redirect(`/ops/autopilot?ran=${job}`);
}
