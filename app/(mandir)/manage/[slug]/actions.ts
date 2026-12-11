"use server";

import { revalidateTag, updateTag } from "next/cache";
import { after } from "next/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import {
  comparableEvent,
  draftParam,
  keepApart,
  listedEvents,
  matchesFor,
} from "@/lib/duplicate-check";
import { feedAddress } from "@/lib/calendar-feed";
import { newApiKey } from "@/lib/events-api";
import { alertAdmins, websiteHelpEmail } from "@/lib/admin-alerts";
import { posterReadingOn as readingPostersOn } from "@/lib/poster-reader";
import {
  isCalendarAddress,
  readWebsitePosters,
  syncWebsite,
  websiteAddress,
} from "@/lib/website-connect";
import { checkWebsite } from "@/lib/website-check";
import { checkEvent, eventInputFrom } from "@/lib/event-form";
import { saveEvent } from "@/lib/event-store";
import {
  eventLiveEmailOn,
  sendEventLive,
  type LiveEvent,
} from "@/lib/event-live-email";
import { requestOrigin } from "@/lib/origin";
import { lookupPostcode } from "@/lib/geo";
import { londonDate } from "@/lib/london";
import { cleanNotice, noticeUntil } from "@/lib/notices";
import { notifyFollowers } from "@/lib/push";
import { noticeMessage } from "@/lib/push-digest";
import { createRobotClient } from "@/lib/supabase/robot";
import {
  isJpeg,
  MAX_PHOTO_BYTES,
  newPhotoName,
  PHOTO_BUCKET,
  PHOTO_WIDTHS,
} from "@/lib/mandir-photo";
import { syncAartiEvents } from "@/lib/aarti-events";
import { parsePracticalDetails } from "@/lib/mandir-form";
import { readingFor } from "@/lib/ai-lessons";
import { queueRead } from "@/lib/poster-queue";
import {
  isPosterType,
  MAX_MESSAGE_CHARS,
  MAX_POSTER_BYTES,
  posterReadingOn,
  readMessage,
  readPoster,
} from "@/lib/poster-reader";
import { likenessFrom, reviewPoster } from "@/lib/poster-review";
import { senderAddress, sendLimiter } from "@/lib/spam";
import { picksFromForm } from "@/lib/quick-events";
import { createSessionClient } from "@/lib/supabase/session";

// Changes a mandir admin makes to their mandir's events. The database's
// row-level security decides who may change what; these actions check the
// form and refresh the public pages afterwards.

// "It's live": emails whoever just put these events on the page, after the
// page has gone back to them (lib/event-live-email.ts).
async function tellWhoAdded(
  mandir: { name: string; town: string; slug: string },
  events: LiveEvent[],
) {
  if (!events.length || !eventLiveEmailOn()) return;
  const [user, siteUrl] = await Promise.all([
    getCurrentUser(),
    requestOrigin(),
  ]);
  after(() => sendEventLive(user?.email ?? null, { mandir, events, siteUrl }));
}

const liveEvent = (
  id: string,
  event: {
    title: string;
    startsAt: Date;
    allDay: boolean;
    rule: string | null;
  },
): LiveEvent => ({
  id,
  title: event.title,
  next_starts_at: event.startsAt.toISOString(),
  all_day: event.allDay,
  recurrence: event.rule,
});

export async function addEvent(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}`);

  const input = eventInputFrom(formData);
  const checked = checkEvent(input);
  if (!checked.ok) back(`error=${checked.error}`);

  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id, slug, name, town")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=failed");

  // Never listed twice. Already on the page: change that one instead. Maybe
  // on the page: the form comes back, as typed, to ask.
  const draft = `draft=${draftParam(input)}#add-event`;
  const listed =
    (
      await listedEvents(
        supabase,
        [mandir.id],
        londonDate(checked.event.startsAt),
      )
    ).get(mandir.id) ?? [];
  const matches = matchesFor(comparableEvent(checked.event), listed);
  const sure = matches.find((m) => m.verdict === "same");
  if (sure) back(`error=duplicate&dup=${sure.id}&${draft}`);
  const different = String(formData.get("different") ?? "").split(",");
  if (matches.some((m) => !different.includes(m.id))) {
    back(`maybe=${matches.map((m) => m.id).join(",")}&${draft}`);
  }

  // Adding it is confirming it.
  const saved = await saveEvent(supabase, mandir.id, checked.event, {
    confirmed: true,
    origin: "mandir",
  });
  if (!saved.ok) {
    back(
      saved.duplicate
        ? `error=duplicate&dup=${saved.duplicate}&${draft}`
        : "error=failed",
    );
  }
  // They said it's different from these: don't ask again.
  await keepApart(
    supabase,
    saved.id,
    matches.map((m) => m.id),
  );
  updateTag(`mandir:${mandir.slug}`);
  updateTag("events");
  await tellWhoAdded(mandir, [liveEvent(saved.id, checked.event)]);
  back("added=1");
}

// Several events at once: the festivals or last year's events the
// committee ticked. Every one is checked before any is saved, so a mistake
// in one row doesn't leave half of them added.
export async function addPickedEvents(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}`);

  const picks = picksFromForm(formData);
  if (!picks.length) back("error=none");
  const checked = picks.map((pick) => ({
    result: checkEvent(pick.input),
    festivalDateId: pick.festivalDateId,
  }));
  for (const { result } of checked) {
    if (!result.ok) back(`error=${result.error}`);
  }

  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id, slug, name, town")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=failed");

  // Anything that is, or may be, on the page already is left out (and
  // said so); it can be added on its own if it's different.
  const listed =
    (await listedEvents(supabase, [mandir.id])).get(mandir.id) ?? [];
  let added = 0;
  let skipped = 0;
  let failed = 0;
  const live: LiveEvent[] = [];
  for (const { result, festivalDateId } of checked) {
    if (!result.ok) continue;
    const item = comparableEvent(result.event);
    if (matchesFor(item, listed).length) {
      skipped += 1;
      continue;
    }
    const saved = await saveEvent(supabase, mandir.id, result.event, {
      confirmed: true,
      origin: "mandir",
      festivalDateId,
    });
    if (saved.ok) {
      added += 1;
      live.push(liveEvent(saved.id, result.event));
      // Two picks for the same event count once.
      listed.push({
        kind: "event",
        id: saved.id,
        ...item,
        time: item.time ?? "",
        cancelled: false,
      });
    } else if (saved.duplicate) {
      skipped += 1;
    } else {
      failed += 1;
    }
  }
  if (added) {
    updateTag(`mandir:${mandir.slug}`);
    updateTag("events");
    await tellWhoAdded(mandir, live);
  }
  const counts = `added=${added}${skipped ? `&skipped=${skipped}` : ""}`;
  if (failed) back(`${counts}&error=failed`);
  back(counts);
}

const CHANGES = {
  confirm: { confirmed_at: "now" },
  cancel: { status: "cancelled" },
  restore: { status: "published" },
  remove: { status: "removed" },
} as const;

// Undoes something Toran did to the page by itself (decision 0041): takes
// off an event it added from the website, puts back one it cancelled, or
// takes off the times it took from the website. As the committee, so the
// website sync then leaves the event as they made it, and the times stay
// off (the database marks them declined).
export async function undoAutopilot(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const id = Number(formData.get("action"));
  const back = (query: string) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}`);
  const supabase = await createSessionClient();
  if (!supabase || !Number.isInteger(id)) back("error=failed");
  const { data: done } = await supabase!
    .from("autopilot_actions")
    .select("id, kind, event_id, mandir_id, undone_at, mandir:mandirs (slug)")
    .eq("id", id)
    .maybeSingle();
  if (!done || done.undone_at) back("error=failed");
  const action = done!;
  if (action.kind === "times") {
    const { error } = await supabase!
      .from("mandirs")
      .update({ opening_hours: null, aarti_times: null })
      .eq("id", action.mandir_id);
    if (error) back("error=failed");
    await syncAartiEvents(supabase!, action.mandir_id, []);
  } else if (
    (action.kind === "added" || action.kind === "cancelled") &&
    action.event_id
  ) {
    const { error } = await supabase!
      .from("events")
      .update({ status: action.kind === "added" ? "removed" : "published" })
      .eq("id", action.event_id);
    if (error) back("error=failed");
  } else {
    back("error=failed");
  }
  await supabase!
    .from("autopilot_actions")
    .update({ undone_at: new Date().toISOString() })
    .eq("id", action.id);
  if (action.mandir) updateTag(`mandir:${action.mandir.slug}`);
  updateTag("events");
  back("done=undone");
}

export async function changeEvent(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const eventId = String(formData.get("event") ?? "");
  const intent = String(formData.get("intent") ?? "");
  const back = (query: string) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}`);

  if (!(intent in CHANGES)) back("error=failed");
  const change = CHANGES[intent as keyof typeof CHANGES];
  const update =
    "confirmed_at" in change
      ? { confirmed_at: new Date().toISOString() }
      : { status: change.status };

  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data, error } = await supabase!
    .from("events")
    .update(update)
    .eq("id", eventId)
    .select("mandir:mandirs (slug)")
    .maybeSingle();
  if (error || !data) back("error=failed");
  if (data!.mandir) updateTag(`mandir:${data!.mandir.slug}`);
  updateTag("events");
  back(`done=${intent}`);
}

// A committee updates its mandir's practical details. Name, town, region
// and status stay with Toran admins (enforced by the database).
export async function updatePracticalDetails(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}`);
  const parsed = parsePracticalDetails(formData);
  if (!parsed.ok) back(`error=${parsed.error}`);
  const values = parsed.values;

  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data: before } = await supabase
    .from("mandirs")
    .select("postcode, latitude")
    .eq("slug", slug)
    .maybeSingle();
  if (!before) back("error=failed");

  let position = {};
  if (before.postcode !== values.postcode || before.latitude === null) {
    position = { latitude: null, longitude: null };
    if (values.postcode) {
      try {
        position = (await lookupPostcode(values.postcode)) ?? position;
      } catch {
        // Saved without a map position; Toran fills it in later.
      }
    }
  }

  const { data, error } = await supabase
    .from("mandirs")
    .update({ ...values, ...position })
    .eq("slug", slug)
    .select("id");
  if (error || !data?.length) back("error=failed");
  // Its aarti times, as daily events in What's on (lib/aarti-events.ts).
  await syncAartiEvents(supabase, data[0].id, values.aarti_times ?? []);
  updateTag(`mandir:${slug}`);
  updateTag("mandirs");
  updateTag("events");
  back("done=details");
}

// The mandir's own events calendar, read every night for new events
// (lib/nightly.ts). A new address starts afresh: it's read tonight.
export async function saveCalendar(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}#calendar`);
  const address = feedAddress(String(formData.get("calendar_url") ?? ""));
  if (!address.ok) back(`error=calendar-${address.error}`);

  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=failed");
  const { error } = await supabase.from("mandir_calendars").upsert({
    mandir_id: mandir.id,
    url: address.url,
    added_at: new Date().toISOString(),
    last_read_at: null,
    last_outcome: null,
    last_found: null,
    last_added: null,
  });
  if (error) back("error=failed");
  back("done=calendar");
}

// A key for the mandir's own website or booking system to put events on
// Toran (decision 0032). The key is shown once, here; Toran keeps only a
// hash of it. The database checks the person is on the committee.
export type ApiKeyState = {
  key?: string;
  label?: string;
  error?: "label" | "too_many" | "failed";
};

export async function createApiKey(
  _state: ApiKeyState,
  formData: FormData,
): Promise<ApiKeyState> {
  const slug = String(formData.get("slug") ?? "");
  const label = String(formData.get("label") ?? "").trim();
  if (label.length < 2 || label.length > 60) return { error: "label" };
  const supabase = await createSessionClient();
  if (!supabase) return { error: "failed" };
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) return { error: "failed" };
  const made = newApiKey();
  const { error } = await supabase.rpc("create_mandir_api_key", {
    target: mandir.id,
    key_label: label,
    hash: made.hash,
    key_prefix: made.prefix,
  });
  if (error)
    return { error: error.hint === "too_many" ? "too_many" : "failed" };
  // The page isn't refreshed, so the sheet stays open with the key in it;
  // the list of keys catches up next time.
  return { key: made.key, label };
}

export async function revokeApiKey(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}#connect-website`);
  const supabase = await createSessionClient();
  if (!supabase) back("error=api-failed");
  const { data } = await supabase.rpc("revoke_mandir_api_key", {
    target: String(formData.get("key") ?? ""),
  });
  back(data ? "done=api-stopped" : "error=api-failed");
}

// "Connect your website" (decision 0032): the committee gives its
// website's address once; Toran reads it straight away, publishes (or
// queues) what it lists, starts reading its posters, and reads it again
// every night (/api/cron/websites). The database checks the person is on
// the committee.
export type ConnectState = {
  error?: "address" | "calendar" | "unreachable" | "failed";
  result?: {
    website: string;
    outcome: "found" | "none" | "blocked";
    found: number;
    published: number;
    updated: number;
    queued: number;
    posters: number;
    readingPosters: number;
    // Pages that write dates out, which Toran's AI reads each night.
    pagesWithDates: number;
    autoPublish: boolean;
  };
};

export async function connectWebsite(
  _state: ConnectState,
  formData: FormData,
): Promise<ConnectState> {
  const slug = String(formData.get("slug") ?? "");
  const typed = String(formData.get("website") ?? "");
  if (isCalendarAddress(typed)) return { error: "calendar" };
  const website = websiteAddress(typed);
  if (!website) return { error: "address" };
  const autoPublish = formData.get("auto_publish") === "on";
  const readPosters = formData.get("read_posters") === "on";
  // "Check my website now" on a connected website keeps its settings; the
  // first connection records whether they chose to publish straight away.
  const again = formData.get("again") === "1";

  const user = await getCurrentUser();
  const supabase = await createSessionClient();
  if (!user || !supabase) return { error: "failed" };
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id, slug, name, town")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) return { error: "failed" };
  // On the committee: the same check the database makes when saving.
  const { data: admin } = await supabase
    .from("mandir_admins")
    .select("mandir_id")
    .eq("mandir_id", mandir.id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!admin) return { error: "failed" };
  if (
    !sendLimiter.allow(`website:${mandir.id}`, senderAddress(await headers()))
  ) {
    return { error: "failed" };
  }

  // A quick look first, so a wrong address isn't saved.
  const result = await checkWebsite(website);
  if (result.outcome === "unreachable") return { error: "unreachable" };

  const connection = {
    mandir_id: mandir.id,
    website,
    auto_publish: autoPublish,
    read_posters: readPosters,
  };
  const { error } = await supabase.from("website_connections").upsert({
    ...connection,
    connected_by: user.id,
    // Theirs now, if Toran had linked it (decision 0042).
    linked_by_toran: false,
    ...(again ? {} : { auto_publish_chosen: autoPublish }),
  });
  if (error) return { error: "failed" };
  // Linked again: any earlier "stop" no longer stands.
  await supabase.from("website_declines").delete().eq("mandir_id", mandir.id);

  // Toran's own access publishes and queues, as the nightly job does.
  const robot = createRobotClient();
  if (!robot) {
    return {
      result: {
        website,
        outcome: result.outcome,
        found: result.events.length,
        published: 0,
        updated: 0,
        queued: 0,
        posters: result.documents.length,
        readingPosters: 0,
        pagesWithDates: 0,
        autoPublish,
      },
    };
  }
  const summary = await syncWebsite(robot, mandir, connection, {
    check: async () => result,
  });
  // The public pages show the new events; refreshed once the answer has
  // gone, so this page isn't reloaded under the committee (which would
  // close the sheet before they see what happened).
  if (summary.published) {
    after(() => {
      revalidateTag(`mandir:${mandir.slug}`, { expire: 0 });
      revalidateTag("events", { expire: 0 });
    });
  }
  const reading =
    readPosters && readingPostersOn()
      ? summary.postersLeft.slice(0, POSTERS_NOW)
      : [];
  if (reading.length) {
    after(() => readWebsitePosters(robot, mandir, reading));
  }
  return {
    result: {
      website,
      outcome: summary.outcome === "unreachable" ? "none" : summary.outcome,
      found: summary.found,
      published: summary.published,
      updated: summary.updated,
      queued: summary.queued,
      posters: summary.posters,
      readingPosters: reading.length,
      pagesWithDates:
        readPosters && readingPostersOn() ? summary.textsLeft.length : 0,
      autoPublish,
    },
  };
}

// Posters read straight away when a website is connected; the rest are
// read over the next nights.
const POSTERS_NOW = 2;

export async function saveWebsiteSettings(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}#connect-website`);
  const supabase = await createSessionClient();
  if (!supabase) back("error=website-failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=website-failed");
  const { error } = await supabase
    .from("website_connections")
    .update({
      auto_publish: formData.get("auto_publish") === "on",
      auto_publish_chosen: true,
      read_posters: formData.get("read_posters") === "on",
    })
    .eq("mandir_id", mandir.id);
  back(error ? "error=website-failed" : "done=website-saved");
}

export async function disconnectWebsite(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}#connect-website`);
  const supabase = await createSessionClient();
  if (!supabase) back("error=website-failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=website-failed");
  const { error } = await supabase
    .from("website_connections")
    .delete()
    .eq("mandir_id", mandir.id);
  if (error) back("error=website-failed");
  // Remembered, so Toran doesn't link it again by itself (decision 0045).
  const { error: kept } = await supabase
    .from("website_declines")
    .upsert({ mandir_id: mandir.id, declined_at: new Date().toISOString() });
  back(kept ? "error=website-failed" : "done=website-off");
}

// "Ask Toran to help": Toran's admins are emailed which mandir (not who)
// and help connect it by hand. Once a day at most.
export async function askWebsiteHelp(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}#connect-website`);
  const supabase = await createSessionClient();
  if (!supabase) back("error=website-failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id, name, town, website")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=website-failed");
  const { data: row } = await supabase
    .from("website_connections")
    .select("help_asked_at")
    .eq("mandir_id", mandir.id)
    .maybeSingle();
  if (!row) back("error=website-failed");
  const asked = row.help_asked_at ? Date.parse(row.help_asked_at) : 0;
  if (Date.now() - asked > 86_400_000) {
    const { error } = await supabase
      .from("website_connections")
      .update({ help_asked_at: new Date().toISOString() })
      .eq("mandir_id", mandir.id);
    if (error) back("error=website-failed");
    const site = await requestOrigin();
    after(() =>
      alertAdmins(
        websiteHelpEmail({ name: mandir.name, town: mandir.town }, site, slug),
      ),
    );
  }
  back("done=website-help");
}

export async function removeCalendar(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}#calendar`);
  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=failed");
  const { error } = await supabase
    .from("mandir_calendars")
    .delete()
    .eq("mandir_id", mandir.id);
  if (error) back("error=failed");
  back("done=calendar-removed");
}

// The committee publishes a poster someone forwarded to Toran (which
// confirms it), or says it's not right.
export async function reviewPosterAsCommittee(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const claimId = String(formData.get("poster") ?? "");
  const choice = String(formData.get("decision") ?? "");
  const decision = choice === "discard" ? "discard" : "publish";
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}`);

  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  // "Fix details": publish the committee's corrected details.
  const result = await reviewPoster(
    supabase,
    claimId,
    decision,
    "committee",
    choice === "edit-publish" ? eventInputFrom(formData) : undefined,
    likenessFrom(formData),
  );
  if (!result.ok) {
    // A correction that didn't pass the checks stays open to fix.
    const said = ["done", "failed", "maybe", "cancelled"].includes(result.error)
      ? result.error
      : "poster";
    back(`${choice === "edit-publish" ? `fix=${claimId}&` : ""}error=${said}`);
  }
  if (decision === "publish") {
    updateTag(`mandir:${result.slug}`);
    updateTag("events");
    if (result.published) {
      const { data: mandir } = await supabase
        .from("mandirs")
        .select("name, town, slug")
        .eq("slug", result.slug)
        .maybeSingle();
      if (mandir) await tellWhoAdded(mandir, [result.published]);
    }
  }
  back(
    `done=${decision === "discard" ? "discarded" : result.merged ? "merged" : "published"}`,
  );
}

// The committee sends a photo or PDF of its own poster; Claude reads the
// events off it and they wait under "Posters waiting for you", to check
// and publish like any other. Only someone on the committee (or a Toran
// admin) can, and only a few at a time, since each one costs a little.
export async function readPosterAsCommittee(formData: FormData) {
  const slug = String(formData.get("mandir") ?? "");
  const file = formData.get("poster");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}`);

  if (!posterReadingOn()) back("error=readingOff#read-poster");
  if (!(file instanceof File) || file.size === 0) {
    back("error=picture#read-poster");
  }
  if (!isPosterType(file.type)) back("error=pictureType#read-poster");
  if (file.size > MAX_POSTER_BYTES) back("error=pictureSize#read-poster");

  const user = await getCurrentUser();
  const supabase = await createSessionClient();
  if (!user || !supabase) back("error=failed#read-poster");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id, name, town")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=failed#read-poster");
  const { data: admin } = await supabase
    .from("mandir_admins")
    .select("mandir_id")
    .eq("mandir_id", mandir.id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!admin && !(user.isToranAdmin && user.aal === "aal2")) {
    back("error=failed#read-poster");
  }
  if (
    !sendLimiter.allow(`poster:${mandir.id}`, senderAddress(await headers()))
  ) {
    back("error=slow#read-poster");
  }

  const { lessons, context } = await readingFor(supabase, mandir);
  const read = await readPoster(
    { data: Buffer.from(await file.arrayBuffer()), type: file.type },
    context,
  );
  if (!read.ok) {
    back(
      `error=${read.error === "refused" ? "pictureRefused" : "pictureFailed"}#read-poster`,
    );
  }
  const { posted, waiting, skipped } = await queueRead(
    supabase,
    mandir.id,
    "printed",
    read.events,
    "",
    { lessons },
  );
  back(
    `read=${waiting.length}&posted=${posted.length}&skipped=${skipped}#${waiting.length ? "posters" : "upcoming"}`,
  );
}

// A message the committee pastes in (say, one forwarded on WhatsApp): the
// same as a poster, read from its text. The events wait under "Posters
// waiting for you" to be checked; the message itself isn't kept.
export async function readMessageAsCommittee(formData: FormData) {
  const slug = String(formData.get("mandir") ?? "");
  const text = String(formData.get("message") ?? "").trim();
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}`);

  if (!posterReadingOn()) back("error=readingOff#read-message");
  if (text.length < 10) back("error=message#read-message");
  if (text.length > MAX_MESSAGE_CHARS) back("error=messageLong#read-message");

  const user = await getCurrentUser();
  const supabase = await createSessionClient();
  if (!user || !supabase) back("error=failed#read-message");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id, name, town")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=failed#read-message");
  const { data: admin } = await supabase
    .from("mandir_admins")
    .select("mandir_id")
    .eq("mandir_id", mandir.id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!admin && !(user.isToranAdmin && user.aal === "aal2")) {
    back("error=failed#read-message");
  }
  if (
    !sendLimiter.allow(`poster:${mandir.id}`, senderAddress(await headers()))
  ) {
    back("error=slow#read-message");
  }

  const { lessons, context } = await readingFor(supabase, mandir);
  const read = await readMessage(text, context);
  if (!read.ok) {
    back(
      `error=${read.error === "refused" ? "messageRefused" : "pictureFailed"}#read-message`,
    );
  }
  const { posted, waiting, skipped } = await queueRead(
    supabase,
    mandir.id,
    "whatsapp",
    read.events,
    "",
    { lessons },
  );
  back(
    `read=${waiting.length}&posted=${posted.length}&skipped=${skipped}&from=message#${waiting.length ? "posters" : "upcoming"}`,
  );
}

// The committee on Toran: invite a colleague by email, cancel an invite,
// take someone off or leave. The database functions decide who may.
const INVITE_ERRORS: Record<string, string> = {
  email: "invite-email",
  member: "invite-member",
  too_many: "invite-too-many",
};

export async function inviteMember(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const email = String(formData.get("email") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}#committee`);

  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=failed");
  const { error } = await supabase.rpc("invite_committee_member", {
    target: mandir.id,
    invitee: email,
  });
  if (error) back(`error=${INVITE_ERRORS[error.message] ?? "failed"}`);
  back("done=invited");
}

export async function cancelInvite(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}#committee`);
  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data, error } = await supabase.rpc("drop_committee_invite", {
    invite: String(formData.get("invite") ?? ""),
  });
  if (error || !data) back("error=failed");
  back("done=uninvited");
}

export async function removeMember(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const member = String(formData.get("member") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}#committee`);
  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const [{ data: mandir }, { data: auth }] = await Promise.all([
    supabase.from("mandirs").select("id").eq("slug", slug).maybeSingle(),
    supabase.auth.getUser(),
  ]);
  if (!mandir) back("error=failed");
  const { data, error } = await supabase.rpc("remove_committee_member", {
    target: mandir.id,
    member,
  });
  if (error || !data) back("error=failed");
  updateTag(`mandir:${slug}`);
  updateTag("mandirs");
  // Leaving: this page is no longer theirs.
  if (member === auth.user?.id) redirect("/account?done=left");
  back("done=removed");
}

// A committee member from before consent was asked gives it (DPIA
// section 5). The database only changes their own place, and only once.
export async function giveConsent(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}`);
  if (formData.get("consent") !== "yes") back("error=consent");
  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=failed");
  const { error } = await supabase.rpc("give_committee_consent", {
    target: mandir.id,
  });
  if (error) back("error=failed");
  back("done=consent");
}

// The committee adds (or changes) a photo of the mandir. The browser has
// already made the two sizes (components/photo-picker.tsx); they're
// checked again here, and the bucket only lets the mandir's own committee
// put files in its folder.
export async function savePhoto(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}#photo`);
  if (formData.get("agree") !== "yes") back("error=photo-agree");
  const files: Uint8Array[] = [];
  for (const width of PHOTO_WIDTHS) {
    const file = formData.get(`photo_${width}`);
    if (!(file instanceof File) || file.size === 0) back("error=photo-none");
    if (file.size > MAX_PHOTO_BYTES) back("error=photo-size");
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isJpeg(bytes)) back("error=photo-none");
    files.push(bytes);
  }

  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id, photo_path")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=failed");

  const bucket = supabase.storage.from(PHOTO_BUCKET);
  const path = `${mandir.id}/${newPhotoName()}`;
  const names = PHOTO_WIDTHS.map((w) => `${path}-${w}.jpg`);
  for (const [i, name] of names.entries()) {
    const { error } = await bucket.upload(name, files[i], {
      contentType: "image/jpeg",
      cacheControl: "31536000",
    });
    if (error) {
      await bucket.remove(names);
      back("error=photo-failed");
    }
  }
  const { data, error } = await supabase
    .from("mandirs")
    .update({ photo_path: path })
    .eq("id", mandir.id)
    .select("id");
  if (error || !data?.length) {
    await bucket.remove(names);
    back("error=photo-failed");
  }
  if (mandir.photo_path) {
    await bucket.remove(
      PHOTO_WIDTHS.map((w) => `${mandir.photo_path}-${w}.jpg`),
    );
  }
  updateTag(`mandir:${slug}`);
  updateTag("mandirs");
  back("done=photo");
}

export async function removePhoto(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}#photo`);
  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id, photo_path")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=failed");
  if (mandir.photo_path) {
    const { data, error } = await supabase
      .from("mandirs")
      .update({ photo_path: null })
      .eq("id", mandir.id)
      .select("id");
    if (error || !data?.length) back("error=photo-failed");
    await supabase.storage
      .from(PHOTO_BUCKET)
      .remove(PHOTO_WIDTHS.map((w) => `${mandir.photo_path}-${w}.jpg`));
  }
  updateTag(`mandir:${slug}`);
  updateTag("mandirs");
  back("done=photo-removed");
}

// A notice to visitors ("Closed today"), shown at the top of the mandir's
// page and its events' pages until its last day (mandir_notices). The
// database checks the committee, the dates and the three-at-once limit.
export async function postNotice(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}#notices`);
  const body = cleanNotice(String(formData.get("body") ?? ""));
  if (!body) back("error=notice-text");
  const until = noticeUntil(
    String(formData.get("length") ?? ""),
    String(formData.get("until") ?? ""),
    londonDate(),
  );
  if (!until) back("error=notice-date");
  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { data: mandir } = await supabase
    .from("mandirs")
    .select("id, slug, name")
    .eq("slug", slug)
    .maybeSingle();
  if (!mandir) back("error=failed");
  const { error } = await supabase
    .from("mandir_notices")
    .insert({ mandir_id: mandir.id, body, until_on: until });
  if (error)
    back(error.code === "23514" ? "error=notice-many" : "error=failed");
  updateTag(`mandir:${slug}`);
  // At once, to everyone who follows the mandir with notifications on
  // (decision 0024), after the page has answered.
  after(async () => {
    const robot = createRobotClient();
    if (robot) {
      await notifyFollowers(robot, mandir.slug, noticeMessage(mandir, body));
    }
  });
  back("done=notice");
}

export async function removeNotice(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const back: (query: string) => never = (query) =>
    redirect(`/manage/${encodeURIComponent(slug)}?${query}#notices`);
  const supabase = await createSessionClient();
  if (!supabase) back("error=failed");
  const { error } = await supabase
    .from("mandir_notices")
    .delete()
    .eq("id", String(formData.get("notice") ?? ""));
  if (error) back("error=failed");
  updateTag(`mandir:${slug}`);
  back("done=notice-removed");
}
