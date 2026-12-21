"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useLocale, useT } from "@/components/use-t";
import { enLive } from "@/lib/i18n/client/live";
import { liveState, type LiveEvent } from "@/lib/live-state";

// The minute, ticking, in the browser; nothing on the server, where the
// page is built ahead of time (as components/open-now.tsx).
function subscribe(update: () => void) {
  const timer = setInterval(update, 30_000);
  return () => clearInterval(timer);
}
const minute = () => Math.floor(Date.now() / 60_000);
const never = () => null;

export function useNow(): number | null {
  const now = useSyncExternalStore(subscribe, minute, never);
  return now === null ? null : now * 60_000;
}

export function useLiveTitle() {
  const locale = useLocale();
  return (e: LiveEvent) => (locale === "gu" && e.title_gu) || e.title;
}

// A line on the home page while something is on: what, where, and a link
// to the rest. Only what has a time: an all-day listing doesn't say it's
// happening now. Nothing at all when nothing is.
export function LiveStrip({
  events,
  href,
}: {
  events: LiveEvent[];
  href: string;
}) {
  const t = useT(enLive);
  const now = useNow();
  const title = useLiveTitle();
  if (now === null) return null;
  const on = liveState(events, now).now.filter((e) => !e.all_day);
  if (on.length === 0) return null;
  const [first] = on;
  return (
    <Link
      href={href}
      className="border-line bg-surface text-ink flex flex-col gap-1 rounded-3xl border px-5 py-4 no-underline"
    >
      <span className="text-kumkum flex items-center gap-2 font-semibold">
        <span aria-hidden="true" className="bg-kumkum size-2.5 rounded-full" />
        {t("live.stripLabel")}
      </span>
      <span className="text-lg font-semibold">
        {title(first)}, {first.mandir.name}
        {on.length > 1 && ` ${t("live.stripMore", { count: on.length - 1 })}`}
      </span>
      <span className="text-peacock font-semibold">
        {t("live.stripOpen")} →
      </span>
    </Link>
  );
}
