import Link from "next/link";
import type { ReactNode } from "react";
import { MandirCover } from "@/components/mandir-cover";

// A mandir as a picture card: its cover, name and town, and what's next
// there.
export function MandirCard({
  mandir,
  href,
  next,
  children,
}: {
  mandir: {
    slug: string;
    name: string;
    town: string;
    tradition?: string | null;
    photo_path?: string | null;
  };
  href: string;
  next?: { when: string; title: string } | null;
  // Anything more to say about it (how far away, open now).
  children?: ReactNode;
}) {
  return (
    <article className="lift has-card-link group border-line bg-surface shadow-card flex h-full flex-col overflow-hidden rounded-3xl border">
      <MandirCover mandir={mandir} className="aspect-[16/10] w-full" />
      <div className="flex flex-1 flex-col gap-0.5 p-4">
        <h3 className="font-display text-xl leading-[1.15]">
          <Link
            href={href}
            className="card-link group-hover:text-peacock no-underline"
          >
            {mandir.name}
          </Link>
        </h3>
        <p className="text-muted">{mandir.town}</p>
        {children}
        {next && (
          <p className="border-line mt-auto border-t pt-2.5 leading-snug">
            <span className="text-date block font-bold">{next.when}</span>
            <span className="line-clamp-1">{next.title}</span>
          </p>
        )}
      </div>
    </article>
  );
}
