import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { costPence } from "@/lib/page-text";
import type { Usage } from "@/lib/poster-reader";

// What each AI read cost, kept for the monthly cap (decision 0037). Every
// kind of read the night jobs make is counted, posters too: they weren't
// at first, so the month's figure was too low and the cap didn't cover
// them.
export type SpendJob = "page_text" | "daily_times" | "poster";

// Notes a read's cost and takes it off what's left for this run.
export async function recordSpend(
  db: SupabaseClient<Database>,
  job: SpendJob,
  usage: Usage | undefined,
  budget: { left: number },
  now: Date,
): Promise<void> {
  if (!usage) return;
  const pence = costPence(usage);
  budget.left -= pence;
  const { error } = await db.from("ai_spend").insert({
    job,
    model: usage.model.slice(0, 60),
    input_tokens: usage.input_tokens,
    output_tokens: usage.output_tokens,
    pence,
    at: now.toISOString(),
  });
  // Not kept, the cap would let too much through: never quiet.
  if (error) console.error("Keeping what an AI read cost failed", error);
}
