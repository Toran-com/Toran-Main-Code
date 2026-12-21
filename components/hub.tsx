"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  type ReactNode,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { countFollow, Star, useFollowing } from "@/components/follow";
import { sendCount } from "@/components/count-visits";
import { CalendarIcon, ClockIcon } from "@/components/icons";
import { usePlan } from "@/components/plan";
import { type MySlot, slotMandir, useMySlots } from "@/components/my-slots";
import {
  actionPillClass,
  cardClass,
  Notice,
  pillButtonClass,
  quietButtonClass,
} from "@/components/ui";
import { type Locale, useLocale, useT } from "@/components/use-t";
import { withLocale } from "@/lib/i18n/paths";
import {
  forgetVisit,
  notePlanned,
  onVisitsChange,
  parseVisits,
  pastVisits,
  setWent,
  visitsSnapshot,
} from "@/lib/event-history";
import { setFollowing } from "@/lib/follow";
import { loadHub, type HubDetails } from "@/lib/hub-actions";
import { comingUp, yearTotals } from "@/lib/hub";
import { enHub } from "@/lib/i18n/client/hub";
import { syncPushMandirs } from "@/lib/push-client";
import { londonDate } from "@/lib/london";
import { planHref } from "@/lib/plan";
import {
  doneSnapshot,
  forgetDone,
  onDoneChange,
  parseDone,
  shiftHours,
  keepEnded,
} from "@/lib/seva-history";
import { FAMILY_ACCOUNTS } from "@/lib/family-flag";

// Fetched only once this phone has something to show in them, so an empty
// My Toran stays light.
const Settings = dynamic(() =>
  import("@/components/hub-settings").then((m) => m.Settings),
);
const MoveIn = dynamic(() =>
  import("@/components/hub-move-in").then((m) => m.MoveIn),
);
const MySlotItem = dynamic(() =>
  import("@/components/seva-slots").then((m) => m.MySlotItem),
);
const OpenNow = dynamic(() =>
  import("@/components/open-now").then((m) => m.OpenNow),
);
const EventCardView = dynamic(() =>
  import("@/components/event-card-view").then((m) => m.EventCardView),
);
const PushToggle = dynamic(() =>
  import("@/components/push-toggle").then((m) => m.PushToggle),
);
const SubscribeCalendar = dynamic(() =>
  import("@/components/subscribe-calendar").then((m) => m.SubscribeCalendar),
);
const MandirCover = dynamic(() =>
  import("@/components/mandir-cover").then((m) => m.MandirCover),
);

// My Toran: everything this phone keeps, in one place, with big tiles at
// the top to jump to each part. Nothing here is stored by Toran: the
// mandirs, plan, past events and seva come from the phone's storage, and
// only their ids are sent to look up names (lib/hub-actions.ts).

export type HubT = (
  key: keyof typeof enHub,
  values?: Record<string, string | number>,
) => string;

// The minute, ticking; null while the page is being built, when there's
// no phone storage to read yet.
function subscribeMinute(update: () => void) {
  const timer = setInterval(update, 30_000);
  return () => clearInterval(timer);
}
const thisMinute = () => Math.floor(Date.now() / 60_000);
const notYet = () => null;

function useVisits() {
  const snapshot = useSyncExternalStore(
    onVisitsChange,
    visitsSnapshot,
    () => "",
  );
  return useMemo(() => parseVisits(snapshot), [snapshot]);
}

function useDone() {
  const snapshot = useSyncExternalStore(onDoneChange, doneSnapshot, () => "");
  return useMemo(() => parseDone(snapshot), [snapshot]);
}

// The names and dates for what's saved, asked for whenever what's saved
// changes. Kept while a new answer is on its way.
function useDetails(
  locale: string,
  slugs: string[],
  events: { id: string; at: string }[],
): HubDetails | null {
  const key = JSON.stringify([locale, slugs, events]);
  const [answer, setAnswer] = useState<{
    key: string;
    details: HubDetails;
  } | null>(null);
  useEffect(() => {
    const [lang, mandirs, asked] = JSON.parse(key) as [
      string,
      string[],
      { id: string; at: string }[],
    ];
    if (!mandirs.length && !asked.length) return;
    let current = true;
    loadHub(lang, mandirs, asked)
      .then((details) => {
        if (current) setAnswer({ key, details });
      })
      .catch(() => {
        if (current) setAnswer({ key, details: { state: "unavailable" } });
      });
    return () => {
      current = false;
    };
  }, [key]);
  return answer?.details ?? null;
}

// "Today" or "Tomorrow" for a time, in UK days.
function soon(at: string, now: Date, t: HubT): string | null {
  const day = londonDate(new Date(at));
  const today = londonDate(now);
  if (day === today) return t("hub.today");
  const tomorrow = londonDate(new Date(now.getTime() + 86_400_000));
  return day === tomorrow ? t("hub.tomorrow") : null;
}

// A date when the names couldn't be loaded.
function plainDate(at: string, locale: string): string {
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : `${locale}-IN`, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Europe/London",
  }).format(new Date(at));
}

type Part = "coming" | "mandirs" | "seva" | "past" | "plan";

export function Hub() {
  const t = useT(enHub) as HubT;
  // Opened from a "move to a new phone" link.
  const [moving] = useState(
    () =>
      typeof window !== "undefined" &&
      window.location.hash.startsWith("#move="),
  );
  const locale = useLocale();
  const minute = useSyncExternalStore(subscribeMinute, thisMinute, notYet);
  const following = useFollowing();
  const plan = usePlan();
  const slots = useMySlots();
  const visits = useVisits();
  const done = useDone();

  // Older plans and seva from before My Toran, brought in once.
  useEffect(() => {
    if (plan.length) notePlanned(plan);
  }, [plan]);
  useEffect(() => {
    if (slots.length) keepEnded(slots);
  }, [slots]);

  const asked = useMemo(
    () => [
      ...plan.map(({ id, at }) => ({ id, at })),
      ...visits.map(({ id, at }) => ({ id, at })),
    ],
    [plan, visits],
  );
  const details = useDetails(locale, following, asked);
  const [seen, setSeen] = useState<Part[]>([]);

  if (minute === null) {
    return <p className="text-muted">{t("hub.loading")}</p>;
  }
  const now = new Date(minute * 60_000);
  const upcoming = comingUp(plan, slots as MySlot[], now);
  const past = pastVisits(visits, now);
  const loaded = details?.state === "ok" ? details : null;
  const waiting =
    details === null && (following.length > 0 || asked.length > 0);
  const year = londonDate(now).slice(0, 4);
  const totals = yearTotals({
    year,
    went: past.went,
    done,
    mandirOf: (id) => loaded?.events[id]?.slug,
  });
  const comingSeva = slots.filter((s) => Date.parse(s.ends_at) > now.getTime());

  function eventTitle(id: string) {
    return loaded?.events[id]?.title ?? t("hub.event");
  }
  function when(id: string, at: string) {
    return loaded?.when[`${id}@${at}`] ?? plainDate(at, locale);
  }

  // What this phone has saved: a part of My Toran shows only once it has
  // something in it, and a phone with nothing yet gets a welcome instead.
  const has: Record<Part, boolean> = {
    coming: upcoming.length > 0,
    mandirs: following.length > 0,
    seva: comingSeva.length > 0 || done.length > 0,
    past: past.ask.length > 0 || past.went.length > 0,
    plan: plan.length > 0,
  };
  // Once a part has shown, it stays for the rest of the visit, so
  // unfollowing or clearing doesn't make it jump away.
  const parts = Object.keys(has) as Part[];
  const newly = parts.filter((p) => has[p] && !seen.includes(p));
  if (newly.length) setSeen([...seen, ...newly]);
  const shows = (p: Part) => has[p] || seen.includes(p);
  const fresh = !parts.some(shows) && slots.length === 0;

  const tiles: {
    href: string;
    label: string;
    detail: string;
    icon: ReactNode;
    show: boolean;
  }[] = [
    {
      href: "#coming",
      label: t("hub.tile.coming"),
      detail: upcoming.length
        ? t("hub.tile.count", { count: upcoming.length })
        : t("hub.tile.nothing"),
      icon: <CalendarIcon />,
      show: shows("coming"),
    },
    {
      href: "#mandirs",
      label: t("hub.tile.mandirs"),
      detail: following.length
        ? t("hub.tile.count", { count: following.length })
        : t("hub.tile.nothing"),
      icon: <Star filled />,
      show: shows("mandirs"),
    },
    {
      href: "#seva",
      label: t("hub.tile.seva"),
      detail:
        comingSeva.length || done.length
          ? t("hub.tile.count", { count: comingSeva.length + done.length })
          : t("hub.tile.nothing"),
      icon: <HandsIcon />,
      show: shows("seva"),
    },
    {
      href: "#past",
      label: t("hub.tile.past"),
      detail: past.ask.length
        ? t("hub.tile.ask", { count: past.ask.length })
        : past.went.length
          ? t("hub.tile.count", { count: past.went.length })
          : t("hub.tile.nothing"),
      icon: <ClockIcon />,
      show: shows("past"),
    },
    {
      href: planHref(
        locale,
        plan.map((p) => p.id),
      ),
      label: t("hub.tile.plan"),
      detail: plan.length
        ? t("hub.tile.count", { count: plan.length })
        : t("hub.tile.nothing"),
      icon: <ListIcon />,
      show: shows("plan"),
    },
    {
      href: "#settings",
      label: t("hub.tile.settings"),
      detail: "",
      icon: <GearIcon />,
      show: true,
    },
  ];

  return (
    <div id="top" className="flex flex-col gap-10 sm:gap-12">
      {moving && <MoveIn t={t} />}
      {/* With family accounts on, the note above the hub says where things
          are kept instead (components/family-account-note.tsx). */}
      {!FAMILY_ACCOUNTS && (
        <p className="text-muted -mt-4 text-lg sm:-mt-6">{t("hub.onlyHere")}</p>
      )}

      {fresh ? (
        <Welcome t={t} locale={locale} />
      ) : (
        <nav aria-label={t("hub.parts")}>
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-3 lg:grid-cols-6">
            {tiles
              .filter((tile) => tile.show)
              .map((tile) => (
                <li key={tile.href}>
                  <a
                    href={tile.href}
                    className={`${cardClass} hover:shadow-lift flex h-full items-center gap-3 p-3 no-underline transition active:scale-[0.98] sm:gap-4 sm:p-4`}
                  >
                    <span className="bg-press/20 text-ink grid size-11 shrink-0 place-items-center rounded-2xl [&_svg]:size-6">
                      {tile.icon}
                    </span>
                    <span className="flex min-w-0 flex-col leading-tight">
                      <span className="text-ink font-bold">{tile.label}</span>
                      {tile.detail && (
                        <span className="text-muted text-base">
                          {tile.detail}
                        </span>
                      )}
                    </span>
                  </a>
                </li>
              ))}
          </ul>
        </nav>
      )}

      {(totals.events > 0 || totals.shifts > 0) && (
        <section aria-labelledby="year" className="flex flex-col gap-3">
          <h2 id="year" className="font-display text-2xl leading-tight">
            {t("hub.year")}
          </h2>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [totals.events, t("hub.stat.events")],
              [totals.shifts, t("hub.stat.shifts")],
              [totals.hours, t("hub.stat.hours")],
              [totals.mandirs, t("hub.stat.mandirs")],
            ].map(([value, label]) => (
              <div
                key={label}
                className="bg-sunk flex flex-col rounded-2xl px-4 py-3"
              >
                <dt className="text-muted order-2 text-base">{label}</dt>
                <dd className="font-display order-1 text-4xl">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {waiting && (
        <p className="text-muted" role="status">
          {t("hub.loading")}
        </p>
      )}
      {details && details.state !== "ok" && <Notice>{t("hub.offline")}</Notice>}

      {shows("coming") && (
        <Section id="coming" title={t("hub.tile.coming")} t={t}>
          {upcoming.length ? (
            <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {upcoming.map((item) => {
                const badge = soon(item.at, now, t);
                if (item.kind === "seva") {
                  const s = item.slot;
                  return (
                    <li key={`seva-${s.slot}`}>
                      <EventCardView
                        id={`seva-${s.slot}`}
                        href={s.path}
                        title={`${t("hub.coming.seva", { role: s.role })}: ${s.title}`}
                        kind="seva"
                        at={s.starts_at}
                        allDay={false}
                        when={s.label}
                        place={s.place}
                      >
                        {badge && (
                          <p>
                            <Pill>{badge}</Pill>
                          </p>
                        )}
                      </EventCardView>
                    </li>
                  );
                }
                const e = loaded?.events[item.id];
                return (
                  <li key={`event-${item.id}`}>
                    <EventCardView
                      id={item.id}
                      href={
                        e?.path ??
                        planHref(
                          locale,
                          plan.map((p) => p.id),
                        )
                      }
                      title={e?.title ?? t("hub.event")}
                      kind={e?.kind ?? "other"}
                      at={item.at}
                      allDay={e?.allDay ?? false}
                      when={when(item.id, item.at)}
                      place={e && `${e.mandir}, ${e.town}`}
                      cancelled={e?.cancelled}
                    >
                      <p className="flex flex-wrap items-center gap-2 pt-1">
                        {badge && <Pill>{badge}</Pill>}
                        {e?.cancelled && (
                          <Pill tone="kumkum">{t("hub.cancelled")}</Pill>
                        )}
                        <span className="text-muted text-base">
                          {t("hub.coming.plan")}
                        </span>
                      </p>
                    </EventCardView>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty
              text={t("hub.coming.empty")}
              links={[
                [
                  withLocale("/whats-on", locale as Locale),
                  t("hub.findEvents"),
                ],
                [withLocale("/seva", locale as Locale), t("hub.findSeva")],
              ]}
            />
          )}
        </Section>
      )}

      {shows("mandirs") && (
        <Section id="mandirs" title={t("hub.tile.mandirs")} t={t}>
          {following.length ? (
            <>
              <PushToggle />
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {following.map((slug) => {
                  const m = loaded?.mandirs[slug];
                  const name = m?.name ?? slug.replace(/-/g, " ");
                  return (
                    <li
                      key={slug}
                      className={`${cardClass} flex flex-col gap-3 overflow-hidden p-5`}
                    >
                      <MandirCover
                        mandir={{
                          slug,
                          name,
                          tradition: m?.tradition,
                          photo_path: m?.photo_path,
                        }}
                        className="-mx-5 -mt-5 aspect-[5/2] w-[calc(100%+2.5rem)] max-w-none"
                      />
                      <div className="flex flex-col gap-1">
                        <Link
                          href={
                            m?.path ??
                            withLocale(`/mandirs/${slug}`, locale as Locale)
                          }
                          className="font-display text-ink hover:text-peacock text-xl leading-[1.15] no-underline"
                        >
                          {name}
                        </Link>
                        {m && <p className="text-muted">{m.town}</p>}
                      </div>
                      {m?.hours && <OpenNow {...m.hours} />}
                      {m &&
                        (m.next ? (
                          <p>
                            <span className="text-muted block text-base">
                              {t("hub.mandirs.next")}
                            </span>
                            <span className="text-date block font-bold">
                              {m.next.when}
                            </span>
                            <Link
                              href={m.next.path}
                              className="text-peacock underline"
                            >
                              {m.next.title}
                            </Link>
                          </p>
                        ) : (
                          <p className="text-muted">
                            {t("hub.mandirs.nothing")}
                          </p>
                        ))}
                      <p className="mt-auto flex flex-wrap gap-2">
                        <Link
                          href={`${withLocale("/whats-on", locale as Locale)}?mandirs=${slug}`}
                          className={pillButtonClass}
                        >
                          {t("hub.mandirs.events")}
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setFollowing(slug, false);
                            void syncPushMandirs();
                            countFollow(slug, false);
                          }}
                          aria-label={t("hub.mandirs.unfollowLabel", { name })}
                          className={pillButtonClass}
                        >
                          {t("hub.mandirs.unfollow")}
                        </button>
                      </p>
                    </li>
                  );
                })}
              </ul>
              <Link
                href={`${withLocale("/whats-on", locale as Locale)}?mandirs=${following.join(",")}`}
                className={`${actionPillClass} self-start`}
              >
                <Star filled />
                {t("hub.mandirs.events")}
              </Link>
              <SubscribeCalendar
                path={`/my/calendar.ics?m=${following.join(",")}`}
                title={t("hub.calendar.title")}
                body={t("hub.calendar.body")}
              />
            </>
          ) : (
            <Empty
              text={t("hub.mandirs.empty")}
              links={[
                [
                  withLocale("/mandirs", locale as Locale),
                  t("hub.findMandirs"),
                ],
              ]}
            />
          )}
        </Section>
      )}

      {shows("seva") && (
        <Section id="seva" title={t("hub.tile.seva")} t={t}>
          {comingSeva.length > 0 && (
            <div className="border-peacock/30 bg-peacock/5 flex flex-col gap-3 rounded-2xl border p-5">
              <h3 className="font-display text-2xl">{t("hub.seva.coming")}</h3>
              <ul className="flex flex-col gap-4">
                {[...comingSeva]
                  .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
                  .map((s) => (
                    <MySlotItem key={s.slot} slug={slotMandir(s)} slot={s}>
                      <p>
                        <Link
                          href={s.path}
                          className="text-peacock font-semibold"
                        >
                          {s.title}
                        </Link>
                        <span className="text-muted">, {s.place}</span>
                      </p>
                    </MySlotItem>
                  ))}
              </ul>
            </div>
          )}
          {done.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="font-display text-2xl">{t("hub.seva.done")}</h3>
              <ul className="divide-line flex flex-col divide-y">
                {done.map((s) => {
                  const hours = shiftHours(s);
                  return (
                    <li key={s.slot} className="flex flex-col gap-1 py-3">
                      <p className="text-date font-bold">{s.label}</p>
                      <p className="text-lg font-semibold">
                        {s.role} ·{" "}
                        <Link href={s.path} className="text-ink">
                          {s.title}
                        </Link>
                      </p>
                      <p className="text-muted flex flex-wrap items-center gap-x-3">
                        <span>{s.place}</span>
                        {hours > 0 && (
                          <span>
                            {hours === 1
                              ? t("hub.seva.hour")
                              : t("hub.seva.hours", { count: hours })}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => forgetDone(s.slot)}
                          aria-label={t("hub.seva.notDoneLabel", {
                            role: s.role,
                            title: s.title,
                          })}
                          className="text-muted cursor-pointer text-base underline"
                        >
                          {t("hub.seva.notDone")}
                        </button>
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {!comingSeva.length && !done.length && (
            <Empty
              text={t("hub.seva.empty")}
              links={[
                [withLocale("/seva", locale as Locale), t("hub.findSeva")],
              ]}
            />
          )}
        </Section>
      )}

      {shows("past") && (
        <Section id="past" title={t("hub.tile.past")} t={t}>
          {past.ask.length > 0 && (
            <div className="border-marigold/40 bg-marigold/10 flex flex-col gap-3 rounded-2xl border p-5">
              <h3 className="font-display text-2xl">{t("hub.past.ask")}</h3>
              <ul className="flex flex-col gap-4">
                {past.ask.slice(0, 5).map((v) => {
                  const title = eventTitle(v.id);
                  const e = loaded?.events[v.id];
                  return (
                    <li key={v.id} className="flex flex-col gap-2">
                      <p>
                        <span className="text-date block font-bold">
                          {when(v.id, v.at)}
                        </span>
                        <span className="text-lg font-semibold">{title}</span>
                        {e && <span className="text-muted">, {e.mandir}</span>}
                      </p>
                      <p className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setWent(v.id, v.at, true);
                            if (e) sendCount("went", e.path);
                          }}
                          aria-label={t("hub.past.yesLabel", { title })}
                          className={`${quietButtonClass} border-peacock px-5 py-2`}
                        >
                          {t("hub.past.yes")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setWent(v.id, v.at, false)}
                          aria-label={t("hub.past.noLabel", { title })}
                          className={`${quietButtonClass} px-5 py-2`}
                        >
                          {t("hub.past.no")}
                        </button>
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {past.went.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="font-display text-2xl">{t("hub.past.went")}</h3>
              <ul className="divide-line flex flex-col divide-y">
                {past.went.map((v) => {
                  const e = loaded?.events[v.id];
                  const title = eventTitle(v.id);
                  return (
                    <li key={v.id} className="flex flex-col gap-1 py-3">
                      <p className="text-date font-bold">{when(v.id, v.at)}</p>
                      {e ? (
                        <Link
                          href={e.path}
                          className="text-ink text-lg font-semibold"
                        >
                          {e.title}
                        </Link>
                      ) : (
                        <p className="text-lg font-semibold">{title}</p>
                      )}
                      <p className="text-muted flex flex-wrap items-center gap-x-3">
                        {e && <span>{`${e.mandir}, ${e.town}`}</span>}
                        <button
                          type="button"
                          onClick={() => forgetVisit(v.id)}
                          aria-label={t("hub.past.removeLabel", { title })}
                          className="text-muted cursor-pointer text-base underline"
                        >
                          {t("hub.past.remove")}
                        </button>
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            !past.ask.length && <Empty text={t("hub.past.empty")} links={[]} />
          )}
        </Section>
      )}

      {!fresh && (
        <Section id="settings" title={t("hub.tile.settings")} t={t}>
          <Settings
            t={t}
            data={{
              following,
              plan,
              visits: visits.slice(0, 100),
              done: done.slice(0, 100),
              // Finished shifts travel in the record of seva done.
              slots: comingSeva as MySlot[],
            }}
          />
        </Section>
      )}
    </div>
  );
}

function Section({
  id,
  title,
  t,
  children,
}: {
  id: string;
  title: string;
  t: HubT;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="flex scroll-mt-28 flex-col gap-4"
    >
      <h2
        id={`${id}-title`}
        className="font-display text-[1.75rem] leading-tight tracking-tight sm:text-5xl"
      >
        {title}
      </h2>
      {children}
      <a
        href="#top"
        className="text-peacock self-start text-base font-semibold"
      >
        {t("hub.backToTop")}
      </a>
    </section>
  );
}

// A phone with nothing saved yet: three ways to start, instead of a page
// of empty parts.
function Welcome({ t, locale }: { t: HubT; locale: Locale }) {
  const starts: [string, string, string, ReactNode][] = [
    [
      "/mandirs",
      t("hub.welcome.follow"),
      t("hub.welcome.followHint"),
      <Star key="star" filled />,
    ],
    [
      "/whats-on",
      t("hub.welcome.plan"),
      t("hub.welcome.planHint"),
      <ListIcon key="list" />,
    ],
    [
      "/seva",
      t("hub.welcome.seva"),
      t("hub.welcome.sevaHint"),
      <HandsIcon key="hands" />,
    ],
  ];
  return (
    <section
      aria-labelledby="welcome"
      className={`${cardClass} flex flex-col gap-4 p-5 sm:p-7`}
    >
      <h2
        id="welcome"
        className="font-display text-2xl leading-tight sm:text-4xl"
      >
        {t("hub.welcome.title")}
      </h2>
      <p>{t("hub.welcome.text")}</p>
      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {starts.map(([href, label, hint, icon]) => (
          <li key={href}>
            <Link
              href={withLocale(href, locale)}
              className="border-line hover:border-peacock/60 flex items-center gap-4 rounded-2xl border p-4 no-underline transition active:scale-[0.98]"
            >
              <span className="bg-press/20 text-ink grid size-14 shrink-0 place-items-center rounded-2xl [&_svg]:size-7">
                {icon}
              </span>
              <span className="flex min-w-0 flex-col break-words">
                <span className="text-ink text-xl font-semibold">{label}</span>
                <span className="text-muted text-base">{hint}</span>
              </span>
              <span aria-hidden="true" className="text-peacock ml-auto text-xl">
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Empty({ text, links }: { text: string; links: [string, string][] }) {
  return (
    <div className="bg-sunk flex flex-col gap-3 rounded-3xl p-5 sm:p-6">
      <p>{text}</p>
      {links.length > 0 && (
        <p className="flex flex-wrap gap-2">
          {links.map(([href, label]) => (
            <Link key={href} href={href} className={actionPillClass}>
              {label} →
            </Link>
          ))}
        </p>
      )}
    </div>
  );
}

function Pill({
  tone = "marigold",
  children,
}: {
  tone?: "marigold" | "kumkum";
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-block rounded-full px-3 py-0.5 text-base font-semibold ${
        tone === "kumkum"
          ? "bg-kumkum/10 text-kumkum"
          : "bg-marigold/15 text-marigold-ink"
      }`}
    >
      {children}
    </span>
  );
}

function HandsIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
    </svg>
  );
}

function ListIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v3M12 18.5v3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M2.5 12h3M18.5 12h3M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" />
    </svg>
  );
}
