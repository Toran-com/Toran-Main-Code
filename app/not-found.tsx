import Link from "next/link";
import { PageShell } from "@/components/page-shell";

// Shown for any address that isn't a page: the ways back into the site,
// not just the home page.
const WAYS = [
  { href: "/whats-on", label: "What's on at mandirs near you" },
  { href: "/mandirs", label: "Find a mandir" },
  { href: "/festivals", label: "Festival dates" },
  { href: "/", label: "The Toran home page" },
];

export default function NotFound() {
  return (
    <PageShell title="Page not found">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/art/mandirs/nagara-night.svg"
        alt=""
        // Not fetched ahead by every page this one stands behind.
        loading="lazy"
        className="aspect-[16/9] w-full rounded-3xl object-cover"
      />
      <p className="text-muted text-lg">
        This page could not be found. It may have moved, or the link may be
        wrong. Try one of these instead:
      </p>
      <ul className="grid gap-3">
        {WAYS.map((w) => (
          <li key={w.href}>
            <Link
              href={w.href}
              className="border-line bg-surface shadow-card hover:shadow-lift flex min-h-14 items-center justify-between gap-3 rounded-2xl border px-5 py-3 text-lg font-bold no-underline transition-shadow"
            >
              {w.label}
              <span aria-hidden="true">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
