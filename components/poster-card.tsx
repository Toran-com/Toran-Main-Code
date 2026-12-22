import Link from "next/link";
import type { ReactNode } from "react";
import { Countdown } from "@/components/countdown";
import { festivalPoster } from "@/lib/skies";

// A festival as a poster: its picture, its name and date on a dark foot so
// they read over any colour, and how many days to go.
export function PosterCard({
  slug,
  name,
  when,
  date,
  href,
  children,
}: {
  slug: string;
  name: string;
  when: string;
  // The day to count down to (YYYY-MM-DD).
  date?: string;
  href: string;
  // Words under the poster.
  children?: ReactNode;
}) {
  return (
    <article className="has-card-link group flex h-full flex-col gap-2 rounded-3xl">
      <div className="poster-face on-picture lift shadow-card relative isolate flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-3xl text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={festivalPoster(slug)}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 -z-10 size-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="flex flex-col items-start gap-1 bg-linear-to-t from-[#150a2b] from-35% via-[#150a2b]/85 to-transparent px-3.5 pt-14 pb-3.5 sm:px-4 sm:pb-4">
          {date && (
            <span className="-ml-1">
              <Countdown date={date} night />
            </span>
          )}
          <h3 className="font-display text-xl leading-[1.1] sm:text-2xl">
            <Link href={href} className="card-link text-white no-underline">
              {name}
            </Link>
          </h3>
          <p className="text-base font-semibold text-white/90">{when}</p>
        </div>
      </div>
      {children && (
        <div className="text-muted flex flex-col gap-1 px-1">{children}</div>
      )}
    </article>
  );
}
