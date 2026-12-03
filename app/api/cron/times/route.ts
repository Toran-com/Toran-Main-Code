import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { runDailyTimes } from "@/lib/daily-times-run";
import { isCronRequest } from "@/lib/nightly";
import { createRobotClient } from "@/lib/supabase/robot";

// GET /api/cron/times: looks at a few mandirs' websites for their opening
// and aarti times, and puts what passes Toran's checks on their pages
// (decision 0040). Started by Vercel Cron (vercel.json) each night after
// the website job, with the CRON_SECRET.
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  if (!isCronRequest(request.headers.get("authorization"))) {
    return new Response("Not found", { status: 404 });
  }
  const db = createRobotClient();
  if (!db) {
    return Response.json(
      { error: "SUPABASE_SECRET_KEY or the database isn't set up" },
      { status: 503 },
    );
  }
  const result = await runDailyTimes(db);
  // The mandirs' pages, and What's on with their aartis, show the new
  // times straight away.
  for (const slug of result.changed) {
    revalidateTag(`mandir:${slug}`, { expire: 0 });
  }
  if (result.changed.length) revalidateTag("events", { expire: 0 });
  return Response.json(result, { headers: { "cache-control": "no-store" } });
}
