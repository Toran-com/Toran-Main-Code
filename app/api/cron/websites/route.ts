import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { isCronRequest } from "@/lib/nightly";
import { createRobotClient } from "@/lib/supabase/robot";
import { runWebsitesNight } from "@/lib/website-adopt";

// GET /api/cron/websites: links the website of any mandir with no
// committee yet (decision 0042), then reads every linked website (decision
// 0032), longest ago first, publishing or queueing what it lists and
// reading a few new posters and pages with AI. Started by Vercel Cron
// (vercel.json) each night after the nightly job, with the CRON_SECRET.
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
  const result = await runWebsitesNight(db);
  // Mandirs' pages and What's on show what changed straight away.
  revalidateTag("events", { expire: 0 });
  revalidateTag("mandirs", { expire: 0 });
  return Response.json(result, { headers: { "cache-control": "no-store" } });
}
