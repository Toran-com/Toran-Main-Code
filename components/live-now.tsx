"use client";

import { useLiveTitle, useNow } from "@/components/live-strip";
import { EventCardView } from "@/components/event-card-view";
import { pillPrimaryClass } from "@/components/ui";
import { useLocale, useT } from "@/components/use-t";
import { enLive } from "@/lib/i18n/client/live";
import { withLocale } from "@/lib/i18n/paths";
import { liveState, type LiveEvent } from "@/lib/live-state";
import { eventPath } from "@/lib/share";

// The /live page: what's on now, then later today, worked out on the
// visitor's phone each minute (decision 0026).
export function LiveNow({ events }: { events: LiveEvent[] }) {
  const t = useT(enLive);
  const now = useNow();
  if (now === null) return null;
  const { now: on, later } = liveState(events, now);
  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="live-now" className="flex flex-col gap-4">
        <h2
          id="live-now"
          className="font-display flex items-center gap-3 text-[1.75rem] leading-tight sm:text-4xl"
        >
          <span
            aria-hidden="true"
            className="live-dot bg-kumkum size-3 rounded-full"
          />
          {t("live.now")}
        </h2>
        {on.length ? (
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {on.map((e) => (
              <LiveRow key={`${e.id}-${e.starts_at}`} event={e} on />
            ))}
          </ul>
        ) : (
          <p className="text-muted text-lg">{t("live.nothingNow")}</p>
        )}
      </section>
      <section aria-labelledby="live-later" className="flex flex-col gap-4">
        <h2
          id="live-later"
          className="font-display text-[1.75rem] leading-tight sm:text-4xl"
        >
          {t("live.later")}
        </h2>
        {later.length ? (
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {later.map((e) => (
              <LiveRow key={`${e.id}-${e.starts_at}`} event={e} on={false} />
            ))}
          </ul>
        ) : (
          <p className="text-muted text-lg">{t("live.nothingLater")}</p>
        )}
      </section>
    </div>
  );
}

function LiveRow({ event, on }: { event: LiveEvent; on: boolean }) {
  const t = useT(enLive);
  const locale = useLocale();
  const title = useLiveTitle();
  const labels = event.labels;
  const when =
    event.all_day || !labels
      ? t("live.allDay")
      : on
        ? `${t("live.started", { time: labels.start })}, ${t("live.until", {
            time: labels.end,
          })}`
        : t("live.from", { time: labels.start });
  return (
    <li>
      <EventCardView
        id={`${event.id}-${event.starts_at}`}
        href={withLocale(eventPath(event.mandir.slug, event.id), locale)}
        title={title(event)}
        kind={event.origin === "aarti" ? "aarti" : event.kind}
        at={event.starts_at}
        allDay={event.all_day}
        when={when}
        place={`${event.mandir.name}, ${event.mandir.town}`}
      >
        {on && event.mandir.live_url && (
          <a
            href={event.mandir.live_url}
            rel="noopener"
            className={`${pillPrimaryClass} relative z-[2] mt-2 self-start no-underline`}
          >
            {t("live.watch")}
          </a>
        )}
      </EventCardView>
    </li>
  );
}
