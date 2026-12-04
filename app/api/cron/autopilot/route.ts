import type { NextRequest } from "next/server";
import { runAutopilot } from "@/lib/autopilot-run";
import { isCronRequest } from "@/lib/nightly";
import { createRobotClient } from "@/lib/supabase/robot";

// GET /api/cron/autopilot: after the night's jobs, looks at how they went
// and emails Toran's admins when something needs them (decision 0041).
// Started by Vercel Cron (vercel.json) with the CRON_SECRET.
export const maxDuration = 60;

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
  return Response.json(await runAutopilot(db), {
    headers: { "cache-control": "no-store" },
  });
}
