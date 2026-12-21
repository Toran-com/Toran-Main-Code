import { dayHeadingClass } from "@/components/ui";
import Link from "next/link";
import { EventCardView } from "@/components/event-card-view";
import { Badge } from "@/components/public-shell";
import { kindLabel, sourceLabel } from "@/lib/event-kinds";
import { formatEventStart, formatMiles, formatTimeOfDay } from "@/lib/format";
import { describeRule } from "@/lib/recurrence";
import { eventPath } from "@/lib/share";
import type { EventNear } from "@/lib/whats-on-view";
import { groupByDay, longDayHeading } from "@/lib/whats-on-view";
import { pageT, localePath, storedLang } from "@/lib/i18n/page";

// Events across mandirs, grouped by day. Each row opens the event's own
// page, which has "Add to calendar" and sharing. One card to a row on a
// phone, two on a laptop.
// Pass "now" on pages rendered per visit, so headings can say "Today";
// leave it out on saved (static) pages. With "more", each day shows at
// most that many events and links to the rest of the day.
export function EventList({
  events,
  now = null,
  more,
}: {
  events: EventNear[];
  now?: Date | null;
  more?: { perDay: number; href: (day: string) => string };
}) {
  const t = pageT();
  return (
    <div className="flex flex-col gap-8 sm:gap-10">
      {groupByDay(events, now).map(({ day, heading, events: all }) => {
        const shown = more ? all.slice(0, more.perDay) : all;
        return (
          <section key={day} className="flex flex-col gap-2">
            <h2 className={dayHeadingClass}>{heading}</h2>
            <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2 xl:gap-4">
              {shown.map((e) => (
                <li key={e.id}>
                  <EventCard event={e} underDay />
                </li>
              ))}
            </ul>
            {more && shown.length < all.length && (
              <p>
                <Link
                  href={more.href(day)}
                  className="text-peacock inline-flex min-h-11 items-center font-semibold"
                >
                  {t("whatsOn.moreOnDay", {
                    count: all.length,
                    day: longDayHeading(day),
                  })}
                </Link>
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}

// One event as a card: its picture, when it is, what it is and where. The
// time comes first, since it's what people scan for. Away from a day
// heading the date is said too.
export function EventCard({
  event: e,
  underDay = false,
}: {
  event: EventNear;
  underDay?: boolean;
}) {
  const t = pageT();
  const cancelled = e.status === "cancelled";
  const rule = e.recurrence && describeRule(e.recurrence, e.origin);
  const source = sourceLabel(e);
  const kind = kindLabel(e.kind);
  const when = underDay
    ? formatTimeOfDay(e.next_starts_at, e.all_day)
    : formatEventStart(e.next_starts_at, e.all_day);
  return (
    <EventCardView
      id={e.id}
      href={localePath(eventPath(e.mandir.slug, e.id))}
      title={e.title}
      titleGu={e.title_gu}
      kind={e.kind}
      at={e.next_starts_at}
      allDay={e.all_day}
      when={when}
      rule={rule}
      lang={storedLang()}
      cancelled={cancelled}
      place={
        <>
          <span lang={storedLang()}>
            {e.mandir.name}
            {` · ${e.mandir.town}`}
          </span>
          {e.miles !== null && ` · ${formatMiles(e.miles)}`}
        </>
      }
    >
      {(cancelled || kind || (source && e.confirmed_at)) && (
        <p className="text-muted mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-base leading-snug">
          {cancelled && <Badge tone="kumkum">{t("event.cancelled")}</Badge>}
          {kind && <span>{kind}</span>}
          {source && e.confirmed_at && (
            <span className="text-leaf-ink font-semibold">
              <span aria-hidden="true">✓ </span>
              {source}
            </span>
          )}
        </p>
      )}
    </EventCardView>
  );
}

export const POSTCODE_CREDIT =
  "Distances use the ONS Postcode Directory: contains OS data © Crown copyright and database right; contains Royal Mail data © Royal Mail copyright and database right; source: Office for National Statistics, licensed under the Open Government Licence v3.0.";
