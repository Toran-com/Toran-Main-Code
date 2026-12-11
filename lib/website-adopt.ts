import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { runWebsiteSync, websiteAddress } from "@/lib/website-connect";

// Toran reads every listed mandir's website (decision 0042): a mandir with
// no committee yet has its website linked by Toran itself, so the nightly
// website job keeps its page in step with it. Such a link follows the
// mandir's website address as Toran's admins change it, and goes when
// the address does. Once a committee runs the page, the link is theirs to
// keep or stop, and Toran doesn't link it again.

type Mandir = { id: string; website: string | null; status: string };
type Link = { mandir_id: string; website: string; linked_by_toran: boolean };

export type AdoptionPlan = {
  add: { mandir_id: string; website: string }[];
  update: { mandir_id: string; website: string }[];
  remove: string[];
};

// Pure, so it's tested on its own.
export function adoptionPlan(
  mandirs: readonly Mandir[],
  links: readonly Link[],
): AdoptionPlan {
  const byMandir = new Map(links.map((l) => [l.mandir_id, l]));
  const plan: AdoptionPlan = { add: [], update: [], remove: [] };
  for (const m of mandirs) {
    const address =
      m.status !== "hidden" && m.website ? websiteAddress(m.website) : null;
    const link = byMandir.get(m.id);
    if (!link) {
      // A committee decides for a page it runs.
      if (address && m.status === "listed") {
        plan.add.push({ mandir_id: m.id, website: address });
      }
      continue;
    }
    if (!link.linked_by_toran) continue;
    if (!address) plan.remove.push(m.id);
    else if (address !== link.website) {
      plan.update.push({ mandir_id: m.id, website: address });
    }
  }
  return plan;
}

// Links, updates and unlinks the websites Toran reads by itself; how many
// of each.
export async function adoptWebsites(db: SupabaseClient<Database>): Promise<{
  added: number;
  updated: number;
  removed: number;
  problem?: string;
}> {
  const [mandirs, links] = await Promise.all([
    db.from("mandirs").select("id, website, status"),
    db
      .from("website_connections")
      .select("mandir_id, website, linked_by_toran"),
  ]);
  // Without both lists, an empty one would look like every mandir gone and
  // unlink every website Toran linked: change nothing, and say why.
  const failed = mandirs.error ?? links.error;
  if (failed || !mandirs.data || !links.data) {
    return {
      added: 0,
      updated: 0,
      removed: 0,
      problem: failed?.message ?? "no list came back",
    };
  }
  const plan = adoptionPlan(mandirs.data, links.data);
  if (plan.add.length) {
    await db.from("website_connections").insert(
      plan.add.map((a) => ({
        ...a,
        linked_by_toran: true,
        // What passes Toran's checks goes on; posters and pages are read.
        auto_publish: true,
        read_posters: true,
      })),
    );
  }
  for (const u of plan.update) {
    await db
      .from("website_connections")
      .update({ website: u.website })
      .eq("mandir_id", u.mandir_id)
      .eq("linked_by_toran", true);
  }
  if (plan.remove.length) {
    await db
      .from("website_connections")
      .delete()
      .in("mandir_id", plan.remove)
      .eq("linked_by_toran", true);
  }
  return {
    added: plan.add.length,
    updated: plan.update.length,
    removed: plan.remove.length,
  };
}

// The night's website job: link any new mandir's website first, then read
// them all (lib/website-connect.ts).
export async function runWebsitesNight(
  db: SupabaseClient<Database>,
  options: Parameters<typeof runWebsiteSync>[1] = {},
) {
  const linked = await adoptWebsites(db);
  // Kept with the run, so the autopilot can say what was linked.
  return {
    linked,
    ...(await runWebsiteSync(db, { ...options, also: { linked } })),
  };
}
