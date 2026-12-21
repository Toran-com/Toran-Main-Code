import Link from "next/link";
import type { ReactNode } from "react";

// A section's name, with the way to the rest of it at the other end of the
// line (under it on a narrow phone).
export function SectionHead({
  id,
  title,
  href,
  more,
}: {
  id: string;
  title: ReactNode;
  href?: string;
  more?: string;
}) {
  return (
    <div className="reveal flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
      <h2
        id={id}
        className="font-display text-[1.75rem] leading-[1.08] tracking-tight sm:text-5xl"
      >
        {title}
      </h2>
      {href && more && (
        <Link
          href={href}
          className="text-peacock inline-flex min-h-11 items-center gap-1 text-lg font-bold no-underline hover:underline"
        >
          {more} <span aria-hidden="true">→</span>
        </Link>
      )}
    </div>
  );
}
