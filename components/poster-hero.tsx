import type { ReactNode } from "react";
import { festivalPoster } from "@/lib/skies";

// The top of a festival's or a season's page: its poster beside its name
// and dates on midnight; on a phone the poster comes first, across the
// screen.
export function PosterHero({
  slug,
  children,
}: {
  // The festival whose poster it is.
  slug: string;
  children: ReactNode;
}) {
  return (
    <header className="bg-night text-on-night rise -mx-4 grid overflow-hidden sm:mx-0 sm:rounded-3xl md:grid-cols-[minmax(0,1fr)_minmax(16rem,38%)]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={festivalPoster(slug)}
        alt=""
        fetchPriority="high"
        className="h-60 w-full object-cover object-center md:order-2 md:h-full md:max-h-[30rem] md:min-h-80"
      />
      <div className="flex min-w-0 flex-col justify-center gap-4 px-5 py-6 sm:px-10 sm:py-10">
        {children}
      </div>
    </header>
  );
}
