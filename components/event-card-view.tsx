import Link from "next/link";
import type { ReactNode } from "react";
import { EventPicture } from "@/components/event-picture";
import { Morph, morphName } from "@/components/morph";

// How an event looks in every list (DESIGN.md): a card with its picture,
// when it is, its name and where. The time comes first, since it's what
// people scan for. Everything arrives already in words, so lists drawn on
// the server and on the phone (My Toran) share it.
export function EventCardView({
  id,
  href,
  title,
  titleGu,
  kind,
  at,
  allDay,
  when,
  rule,
  place,
  cancelled = false,
  lang,
  id2,
  children,
}: {
  id: string;
  href: string;
  title: string;
  titleGu?: string | null;
  kind: string;
  at: string;
  allDay: boolean;
  when: string;
  // "Every Saturday".
  rule?: string | null;
  // The mandir and town, or a room or another place.
  place?: ReactNode;
  cancelled?: boolean;
  // The language its name is stored in, when it isn't the page's.
  lang?: string;
  // The card's own address on the page ("event-…").
  id2?: string;
  // Badges and notes under it.
  children?: ReactNode;
}) {
  return (
    <article
      id={id2}
      className="reveal has-card-link group border-line bg-surface shadow-card hover:shadow-lift flex h-full scroll-mt-28 gap-3.5 rounded-3xl border p-3 transition-shadow duration-200 sm:gap-4 sm:p-3.5"
    >
      <Morph name={morphName.eventDate(id)}>
        <EventPicture
          title={title}
          kind={kind}
          at={at}
          allDay={allDay}
          className={`size-[min(5.25rem,23vw)] rounded-2xl sm:size-24 ${cancelled ? "grayscale" : ""}`}
        />
      </Morph>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 self-center">
        <p className="text-date leading-snug font-bold">
          {when}
          {rule && (
            <span className="text-muted font-semibold">{` · ${rule}`}</span>
          )}
        </p>
        <Morph name={morphName.eventTitle(id)}>
          <h3
            lang={lang}
            className={`font-display text-xl leading-[1.15] break-words sm:text-[1.375rem] ${cancelled ? "line-through" : ""}`}
          >
            <Link
              href={href}
              className="card-link group-hover:text-peacock no-underline"
            >
              {title}
            </Link>
          </h3>
        </Morph>
        {titleGu && (
          <p lang="gu" className="font-semibold">
            {titleGu}
          </p>
        )}
        {place && <p className="text-muted leading-snug">{place}</p>}
        {children}
      </div>
    </article>
  );
}
