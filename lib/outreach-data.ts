import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { londonDate } from "@/lib/london";
import { OUTREACH_DAYS, readOutreach } from "@/lib/outreach";
import { siteUrl } from "@/lib/site";

// Every mandir's numbers for the outreach kit (lib/outreach.ts), read as a
// Toran admin: null when they couldn't be read.
export async function loadOutreach(db: SupabaseClient<Database>) {
  const since = new Date(
    Date.parse(`${londonDate()}T12:00:00Z`) - OUTREACH_DAYS * 86_400_000,
  )
    .toISOString()
    .slice(0, 10);
  const { data, error } = await db.rpc("outreach_numbers", { since });
  return error ? null : readOutreach(data);
}

export function outreachLinks(slug: string) {
  return {
    page: `${siteUrl()}/mandirs/${slug}`,
    join: `${siteUrl()}/join?mandir=${slug}`,
  };
}
