"use client";

import { Icon } from "@/components/icon";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { sendCount } from "@/components/count-visits";
import {
  actionPillClass,
  buttonClass,
  quietButtonClass,
} from "@/components/ui";
import { type Locale, useLocale, useT } from "@/components/use-t";
import {
  followingSnapshot,
  onFollowingChange,
  parseFollowing,
  setFollowing,
} from "@/lib/follow";
import {
  familyState,
  familyStateOnServer,
  onFamilyState,
} from "@/lib/family-state";
import { enFollow } from "@/lib/i18n/client/follow";
import { withLocale } from "@/lib/i18n/paths";

// Fetched once a mandir is followed: only then is there something to be told.
const PushToggle = dynamic(() =>
  import("@/components/push-toggle").then((m) => m.PushToggle),
);

// Following mandirs on this phone (lib/follow.ts): a button on a mandir's
// page, and on What's on a way to show only the mandirs followed.

export function useFollowing(): string[] {
  const snapshot = useSyncExternalStore(
    onFollowingChange,
    followingSnapshot,
    // Drawn as "not following" first, then as saved on the phone.
    () => "",
  );
  return useMemo(() => parseFollowing(snapshot), [snapshot]);
}

export function whatsOnHref(
  locale: Locale,
  base: string,
  slugs: string[],
): string {
  const page = base || withLocale("/whats-on", locale);
  const [path, query = ""] = page.split("?");
  const params = new URLSearchParams(query);
  params.set("mandirs", slugs.join(","));
  return `${path}?${params.toString().replace(/%2C/g, ",")}`;
}

// The bell of Follow: soft until it's followed, then solid.
export function Star({ filled }: { filled: boolean }) {
  return (
    <Icon
      name={filled ? "following" : "follow"}
      className="follow-bell size-5"
    />
  );
}

// Tells Toran's counter that someone followed (or stopped following) a
// mandir: one more, or one fewer, on its total, with nothing about who
// (decision 0022). Who follows whom stays on the phone.
export function countFollow(slug: string, on: boolean) {
  sendCount(on ? "follow" : "unfollow", `/mandirs/${slug}`);
}

// Asks the service worker (public/sw.js) to keep the followed mandirs'
// pages for offline use, and to forget ones no longer followed. Just the
// addresses go to the phone's own service worker; nothing reaches Toran.
export function keepOffline(locale: Locale) {
  const worker =
    typeof navigator === "undefined"
      ? null
      : navigator.serviceWorker?.controller;
  if (!worker) return;
  const paths = parseFollowing(followingSnapshot()).map((slug) =>
    withLocale(`/mandirs/${slug}`, locale),
  );
  worker.postMessage({ type: "followed", paths });
}

// "Follow" on a mandir's page; once followed, where to see its events.
// "beside": the button sits beside a heading in a wrapping row, and the
// note drops onto a line of its own below them.
export function FollowButton({
  slug,
  beside = false,
}: {
  slug: string;
  beside?: boolean;
}) {
  const t = useT(enFollow);
  const locale = useLocale();
  // Kept on the family's account too, once they've agreed (decision 0020).
  const onAccount =
    useSyncExternalStore(onFamilyState, familyState, familyStateOnServer) ===
    "on";
  const following = useFollowing();
  const on = following.includes(slug);
  return (
    <div className={beside ? "contents" : "flex flex-col gap-2"}>
      <button
        type="button"
        aria-pressed={on}
        onClick={(e) => {
          const button = e.currentTarget;
          setFollowing(slug, !on);
          if (!on) {
            void import("@/lib/petals").then((m) => m.celebrateFollow(button));
          }
          countFollow(slug, !on);
          keepOffline(locale);
          void import("@/lib/push-client").then((m) => m.syncPushMandirs());
        }}
        className={
          on
            ? `${quietButtonClass} w-full`
            : // The one thing Toran most wants for you here: to hear what's
              // on at your mandir without looking for it.
              buttonClass
        }
      >
        <Star filled={on} />
        {on ? t("follow.following") : t("follow.follow")}
      </button>
      {on && (
        <p
          className={`text-muted text-base ${beside ? "basis-full" : ""}`}
          aria-live="polite"
        >
          {onAccount ? t("follow.savedAccount") : t("follow.saved")}{" "}
          <Link
            href={whatsOnHref(locale, "", following)}
            className="text-peacock font-semibold underline"
          >
            {t("follow.see")}
          </Link>
        </p>
      )}
      {on && (
        <div className={beside ? "basis-full" : ""}>
          <PushToggle compact />
        </div>
      )}
    </div>
  );
}

// On What's on: "Only mandirs I follow", when this phone follows any.
// "href" is What's on with the visitor's other choices.
export function FollowedOnly({ href }: { href: string }) {
  const t = useT(enFollow);
  const locale = useLocale();
  const following = useFollowing();
  if (!following.length) return null;
  return (
    <Link
      href={whatsOnHref(locale, href, following)}
      className={`${actionPillClass} self-start`}
    >
      <Star filled />
      {t("follow.only", { count: following.length })}
    </Link>
  );
}
