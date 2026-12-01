"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireToranAdmin } from "@/lib/auth";
import { checkEvent, eventInputFrom } from "@/lib/event-form";
import { correctPoster, likenessFrom, reviewPoster } from "@/lib/poster-review";
import {
  checkLink,
  POSTER_SOURCES,
  posterFrom,
  type PosterSource,
} from "@/lib/posters";
import { createSessionClient } from "@/lib/supabase/session";
import { alreadyKnown, comparableInput, knownFor } from "@/lib/duplicate-check";
import { readingFor } from "@/lib/ai-lessons";
import { posterSource, queueRead } from "@/lib/poster-queue";
import { londonDate } from "@/lib/london";
import {
  isPosterType,
  MAX_MESSAGE_CHARS,
  MAX_POSTER_BYTES,
  posterReadingOn,
  readMessage,
  readPoster,
} from "@/lib/poster-reader";
import {
  CLEARED_QUEUE_NOTE,
  hasPassed,
  PAST_QUEUE_NOTE,
} from "@/lib/queue-dates";
import { fetchDocument } from "@/lib/website-check";
import { parseWebsiteEvents } from "@/lib/website-import";

// Toran types up a poster or message forwarded about a mandir's event. It
// waits in the queue for the mandir's committee to publish, or for Toran
// to publish if nobody looks after the mandir yet.
export async function addPoster(formData: FormData) {
  await requireToranAdmin("/ops/posters");
  const slug = String(formData.get("mandir") ?? "");
  const from = String(formData.get("from") ?? "");
  const link = String(formData.get("link") ?? "").trim();
  const back: (query: string) => never = (query) =>
    redirect(
      `/ops/posters?add=type&mandir=${encodeURIComponent(slug)}&${query}#add`,
    );

  if (!(from in POSTER_SOURCES) || from === "visitor") back("error=from");
  if (!checkLink(link)) back("error=link");
  const input = eventInputFrom(formData);
  const checked = checkEvent(input);
  if (!checked.ok) back(`error=${checked.error}`);

  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=mandir");
  // Already listed, waiting or discarded: not queued twice.
  const known = await knownFor(supabase, [mandir.id]);
  if (alreadyKnown(comparableInput(input), known.get(mandir.id))) {
    back("error=already");
  }

  const sourceId = await posterSource(
    supabase,
    mandir.id,
    from as PosterSource,
  );
  const { error } = await supabase.from("event_claims").insert({
    mandir_id: mandir.id,
    source_id: sourceId,
    proposed: { ...input, from, link },
    confidence: 0.6,
  });
  if (error) back("error=failed");
  // The form stays open, with the same mandir, for the next one.
  back("added=1");
}

export async function reviewPosterAsToran(formData: FormData) {
  await requireToranAdmin("/ops/posters");
  const claimId = String(formData.get("poster") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const group = String(formData.get("group") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(
      `/ops/posters?${group ? `from=${encodeURIComponent(group)}&` : ""}${query}`,
    );
  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");

  // Corrected details, kept for the committee to publish.
  if (decision === "edit") {
    const result = await correctPoster(
      supabase,
      claimId,
      eventInputFrom(formData),
    );
    if (!result.ok) back(`fix=${claimId}&error=${result.error}`);
    back("done=corrected");
  }

  const publish = decision !== "discard";
  const result = await reviewPoster(
    supabase,
    claimId,
    publish ? "publish" : "discard",
    "toran",
    decision === "edit-publish" ? eventInputFrom(formData) : undefined,
    likenessFrom(formData),
  );
  if (!result.ok) {
    // A correction that didn't pass the checks stays open to fix.
    back(
      `${decision === "edit-publish" ? `fix=${claimId}&` : ""}error=${result.error}`,
    );
  }
  if (publish) {
    updateTag(`mandir:${result.slug}`);
    updateTag("events");
  }
  back(
    `done=${!publish ? "discarded" : result.merged ? "merged" : "published"}`,
  );
}

// Each of these published as if done one at a time: the same checks, so
// a copy is never listed twice and anything that needs a closer look (or
// that someone else has dealt with meanwhile) stays in the queue.
async function publishEach(
  supabase: NonNullable<Awaited<ReturnType<typeof createSessionClient>>>,
  ids: readonly string[],
): Promise<number> {
  let published = 0;
  const slugs = new Set<string>();
  for (const id of ids) {
    const result = await reviewPoster(supabase, id, "publish", "toran");
    if (result.ok) {
      published += 1;
      slugs.add(result.slug);
    }
  }
  for (const slug of slugs) updateTag(`mandir:${slug}`);
  if (published) updateTag("events");
  return published;
}

function posterIds(formData: FormData, max: number): string[] {
  return [
    ...new Set(
      formData
        .getAll("poster")
        .map(String)
        .filter((id) => /^[0-9a-f-]{36}$/.test(id)),
    ),
  ].slice(0, max);
}

// The ticked items, published in one go. Only ones Toran may publish with
// no look-alikes get a tick box.
export async function publishTicked(formData: FormData) {
  await requireToranAdmin("/ops/posters");
  const group = String(formData.get("group") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(
      `/ops/posters?${group ? `from=${encodeURIComponent(group)}&` : ""}${query}`,
    );
  const ids = posterIds(formData, MAX_TICKED);
  if (ids.length === 0) back("error=ticked");
  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const published = await publishEach(supabase, ids);
  back(`published=${published}&left=${ids.length - published}`);
}

const MAX_TICKED = 100;

// Everything ready, published with one press: each item the page showed
// that Toran may publish straight away (no committee to wait for, nothing
// like it listed or waiting, its date still to come). Ones waiting for a
// committee, or that look like something already there, aren't sent.
export async function publishAllReady(formData: FormData) {
  await requireToranAdmin("/ops/posters");
  const group = String(formData.get("group") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(
      `/ops/posters?${group ? `from=${encodeURIComponent(group)}&` : ""}${query}`,
    );
  const ids = posterIds(formData, MAX_READY);
  if (ids.length === 0) back("published=0&left=0");
  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const published = await publishEach(supabase, ids);
  back(`published=${published}&left=${ids.length - published}`);
}

// Kept within the page's time limit (maxDuration in page.tsx).
const MAX_READY = 300;

// Several events read from mandirs' own websites, pasted as spreadsheet
// rows (lib/website-import.ts). Each joins the queue "From the mandir's
// website"; anything the mandir already has, or that's already waiting,
// is skipped, so the same paste can safely be sent again.
export async function importWebsiteEvents(formData: FormData) {
  await requireToranAdmin("/ops/posters");
  const { rows, problems } = parseWebsiteEvents(
    String(formData.get("rows") ?? ""),
  );
  const supabase = await createSessionClient();
  if (!supabase) redirect("/ops/posters?add=rows&error=failed#add");

  const slugs = [...new Set(rows.map((r) => r.slug))];
  const { data: mandirs } = slugs.length
    ? await supabase.from("mandirs").select("id, slug").in("slug", slugs)
    : { data: [] };
  const ids = new Map((mandirs ?? []).map((m) => [m.slug, m.id]));

  const known = await knownFor(supabase, [...ids.values()]);
  let added = 0;
  let skipped = 0;
  for (const slug of slugs) {
    const mandirId = ids.get(slug);
    const mine = rows.filter((r) => r.slug === slug);
    if (!mandirId) {
      problems.push(
        ...mine.map((r) => ({ line: r.line, problem: "mandir" as const })),
      );
      continue;
    }
    // Anything already listed, waiting or discarded is left out; a
    // possible copy joins the queue, flagged for the reviewer.
    const fresh = mine.filter(
      (r) => !alreadyKnown(comparableInput(r.input), known.get(mandirId)),
    );
    skipped += mine.length - fresh.length;
    if (!fresh.length) continue;
    const sourceId = await posterSource(supabase, mandirId, "website");
    const { error } = await supabase.from("event_claims").insert(
      fresh.map((r) => ({
        mandir_id: mandirId,
        source_id: sourceId,
        proposed: { ...r.input, from: "website", link: r.link },
        // Read by a person from the mandir's own page: likely right, but
        // still checked before it's published.
        confidence: 0.7,
      })),
    );
    if (error) {
      problems.push(
        ...fresh.map((r) => ({ line: r.line, problem: "failed" as const })),
      );
    } else {
      added += fresh.length;
    }
  }

  const report = problems
    .sort((a, b) => a.line - b.line)
    .slice(0, 30)
    .map((p) => `${p.line}:${p.problem}`)
    .join(",");
  redirect(
    `/ops/posters?add=rows&imported=${added}&skipped=${skipped}${report ? `&problems=${encodeURIComponent(report)}` : ""}#add`,
  );
}

// Toran sends a photo or PDF of a poster; Claude reads the events off it
// (lib/poster-reader.ts) and each one joins the queue to be checked, like
// one typed up by hand. Events already listed or waiting are left out.
export async function readPosterPicture(formData: FormData) {
  await requireToranAdmin("/ops/posters");
  const slug = String(formData.get("mandir") ?? "");
  const from = String(formData.get("from") ?? "");
  const file = formData.get("poster");
  const back: (query: string) => never = (query) =>
    redirect(
      `/ops/posters?add=photo&mandir=${encodeURIComponent(slug)}&${query}#add`,
    );

  if (!posterReadingOn()) back("error=readingOff");
  if (!(from in POSTER_SOURCES) || from === "visitor") back("error=from");
  if (!(file instanceof File) || file.size === 0) back("error=picture");
  if (!isPosterType(file.type)) back("error=pictureType");
  if (file.size > MAX_POSTER_BYTES) back("error=pictureSize");

  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id, name, town")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=mandir");

  const { lessons, context } = await readingFor(supabase, mandir);
  const read = await readPoster(
    { data: Buffer.from(await file.arrayBuffer()), type: file.type },
    context,
  );
  if (!read.ok)
    back(
      `error=${read.error === "refused" ? "pictureRefused" : "pictureFailed"}`,
    );

  const { waiting, posted, skipped } = await queueRead(
    supabase,
    mandir.id,
    from as PosterSource,
    read.events,
    "",
    { lessons },
  );
  redirect(
    `/ops/posters?read=${waiting.length}&posted=${posted.length}&skipped=${skipped}`,
  );
}

// A patrika or poster the website check found on a mandir's site
// (/ops/websites): fetched as carefully as the site's pages, and read
// like one sent in. Only what a check found for that mandir can be read,
// so this can't be used to fetch anything else.
export async function readFoundPatrika(formData: FormData) {
  await requireToranAdmin("/ops/websites");
  const slug = String(formData.get("mandir") ?? "");
  const url = String(formData.get("url") ?? "");
  const back: (error: string) => never = (error) =>
    redirect(`/ops/websites?error=${error}`);

  if (!posterReadingOn()) back("readingOff");
  const supabase = await createSessionClient();
  if (!supabase) back("failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id, name, town")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("failed");
  const { data: checks } = await supabase
    .from("sources")
    .select("last_documents")
    .eq("mandir_id", mandir.id)
    .eq("kind", "crawler");
  const found = (checks ?? [])
    .flatMap((c) => (Array.isArray(c.last_documents) ? c.last_documents : []))
    .some((d) => !!d && typeof d === "object" && "url" in d && d.url === url);
  if (!found) back("notFound");

  const file = await fetchDocument(url, MAX_POSTER_BYTES);
  if (!file.ok) back(file.error);
  if (!isPosterType(file.type)) back("documentType");

  const { lessons, context } = await readingFor(supabase, mandir);
  const read = await readPoster({ data: file.data, type: file.type }, context);
  if (!read.ok) back(read.error === "refused" ? "refused" : "readFailed");

  const { waiting, posted, skipped } = await queueRead(
    supabase,
    mandir.id,
    "website",
    read.events,
    url.length <= 300 ? url : "",
    { lessons },
  );
  redirect(
    `/ops/posters?read=${waiting.length}&posted=${posted.length}&skipped=${skipped}`,
  );
}

// A message someone sent Toran (often a WhatsApp forward), pasted in:
// Claude reads the events out of it, as with a poster, and each one joins
// the queue to be checked.
export async function readMessageAsToran(formData: FormData) {
  await requireToranAdmin("/ops/posters");
  const slug = String(formData.get("mandir") ?? "");
  const from = String(formData.get("from") ?? "");
  const text = String(formData.get("message") ?? "").trim();
  const back: (query: string) => never = (query) =>
    redirect(
      `/ops/posters?add=message&mandir=${encodeURIComponent(slug)}&${query}#add`,
    );

  if (!posterReadingOn()) back("error=readingOff");
  if (!(from in POSTER_SOURCES) || from === "visitor") back("error=from");
  if (text.length < 10) back("error=message");
  if (text.length > MAX_MESSAGE_CHARS) back("error=messageLong");

  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id, name, town")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=mandir");

  const { lessons, context } = await readingFor(supabase, mandir);
  const read = await readMessage(text, context);
  if (!read.ok) {
    back(
      `error=${read.error === "refused" ? "messageRefused" : "pictureFailed"}`,
    );
  }
  const { waiting, posted, skipped } = await queueRead(
    supabase,
    mandir.id,
    from as PosterSource,
    read.events,
    "",
    { lessons },
  );
  redirect(
    `/ops/posters?read=${waiting.length}&posted=${posted.length}&skipped=${skipped}&from-message=1`,
  );
}

// Everything waiting whose date has passed, discarded in one go (the
// nightly job does the same each night, lib/nightly.ts). Each is checked
// again here, so only items still waiting and still past are touched.
export async function discardPast(formData: FormData) {
  await requireToranAdmin("/ops/posters");
  const group = String(formData.get("group") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(
      `/ops/posters?${group ? `from=${encodeURIComponent(group)}&` : ""}${query}`,
    );
  const ids = [
    ...new Set(
      formData
        .getAll("poster")
        .map(String)
        .filter((id) => /^[0-9a-f-]{36}$/.test(id)),
    ),
  ].slice(0, MAX_PAST);
  if (ids.length === 0) back("cleared=0");
  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");

  const { data: claims } = await supabase
    .from("event_claims")
    .select("id, proposed")
    .in("id", ids)
    .eq("status", "pending");
  const today = londonDate(new Date());
  const past = (claims ?? []).flatMap((c) => {
    const poster = posterFrom(c.proposed);
    return poster && hasPassed(poster, today) ? [c.id] : [];
  });
  if (past.length === 0) back("cleared=0");
  const { data: done, error } = await supabase
    .from("event_claims")
    .update({ status: "rejected", note: PAST_QUEUE_NOTE })
    .in("id", past)
    .eq("status", "pending")
    .select("id");
  if (error) back("error=failed");
  back(`cleared=${done?.length ?? 0}`);
}

const MAX_PAST = 500;

// Everything waiting, discarded in one go, to start the queue afresh. Only
// what the page showed (and is still waiting) is touched, so anything
// sent in since stays. Discarded, not deleted: each keeps a note saying
// why, and nothing is published.
export async function discardAll(formData: FormData) {
  await requireToranAdmin("/ops/posters");
  const ids = [
    ...new Set(
      formData
        .getAll("poster")
        .map(String)
        .filter((id) => /^[0-9a-f-]{36}$/.test(id)),
    ),
  ].slice(0, MAX_ALL);
  if (ids.length === 0) redirect("/ops/posters?emptied=0");
  const supabase = await createSessionClient();
  if (!supabase) redirect("/ops/posters?error=failed");
  const { data: done, error } = await supabase
    .from("event_claims")
    .update({ status: "rejected", note: CLEARED_QUEUE_NOTE })
    .in("id", ids)
    .eq("status", "pending")
    .select("id");
  if (error) redirect("/ops/posters?error=failed");
  redirect(`/ops/posters?emptied=${done?.length ?? 0}`);
}

const MAX_ALL = 2000;
