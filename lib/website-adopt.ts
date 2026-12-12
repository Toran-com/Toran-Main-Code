import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { runWebsiteSync, websiteAddress } from "@/lib/website-connect";
import { publishWaitingWebsiteEvents } from "@/lib/website-queue";

// Toran reads every mandir's website (decisions 0042 and 0045): a mandir
// whose website nobody has linked has it linked by Toran itself, with or
// without a committee, so the nightly website job keeps its page in step
// with it. Such a link follows the mandir's website address as Toran's
// admins change it, and goes when the address does. A committee can link
// it themselves (it's theirs then) or stop it, and once stopped Toran
// doesn't link it again (website_declines).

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
  // Mandirs whose committee stopped Toran reading their website.
  declined: ReadonlySet<string> = new Set(),
): AdoptionPlan {
  const byMandir = new Map(links.map((l) => [l.mandir_id, l]));
  const plan: AdoptionPlan = { add: [], update: [], remove: [] };
  for (const m of mandirs) {
    const address =
      m.status !== "hidden" && m.website ? websiteAddress(m.website) : null;
    const link = byMandir.get(m.id);
    if (!link) {
      // Listed or claimed alike, unless the committee said no.
      if (
        address &&
        (m.status === "listed" || m.status === "claimed") &&
        !declined.has(m.id)
      ) {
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
  const [mandirs, links, declines] = await Promise.all([
    db.from("mandirs").select("id, website, status"),
    db
      .from("website_connections")
      .select("mandir_id, website, linked_by_toran"),
    db.from("website_declines").select("mandir_id"),
  ]);
  // Without every list, an empty one would look like every mandir gone (and
  // unlink every website Toran linked) or no committee saying no: change
  // nothing, and say why.
  const failed = mandirs.error ?? links.error ?? declines.error;
  if (failed || !mandirs.data || !links.data || !declines.data) {
    return {
      added: 0,
      updated: 0,
      removed: 0,
      problem: failed?.message ?? "no list came back",
    };
  }
  const plan = adoptionPlan(
    mandirs.data,
    links.data,
    new Set(declines.data.map((d) => d.mandir_id)),
  );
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
  // What earlier website checks left waiting goes on (decision 0046).
  const fromQueue = await publishWaitingWebsiteEvents(db, {
    now: options.now,
  });
  // Kept with the run, so the autopilot can say what was linked and taken.
  return {
    linked,
    fromQueue,
    ...(await runWebsiteSync(db, { ...options, also: { linked, fromQueue } })),
  };
}
