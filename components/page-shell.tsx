import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { SiteHeader } from "@/components/public-shell";

// The narrow card layout used by login, account, committee and admin
// pages, under the site's own header so the main menu is always there.
export function PageShell({
  title,
  wide = false,
  full = false,
  scene = !full && !wide,
  titleHidden = full,
  children,
}: {
  title: string;
  // Wider pages for admin lists and forms.
  wide?: boolean;
  // The full width of the screen, for the committee's own page.
  full?: boolean;
  // The title for screen readers only, when the page shows its own (a
  // committee's pages show the mandir's name).
  titleHidden?: boolean;
  // The skyline behind it, from laptop size up.
  scene?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      {/* Committee and admin pages have addresses only known on the day
          (/manage/[slug]), and the header's menu reads the address, so it
          arrives with the page rather than being built ahead. */}
      <Suspense fallback={<div className="h-16 sm:h-[4.25rem]" />}>
        <SiteHeader />
      </Suspense>
      {/* A narrow page (log in, your account, a form) stands before the
          home page's skyline from laptop size up, so it doesn't sit in an
          empty screen. Decoration only. */}
      {scene && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 bottom-0 z-0 hidden h-72 bg-[url(/art/skyline-dusk.svg)] bg-[length:auto_100%] bg-[center_bottom] bg-repeat-x opacity-30 lg:block"
        />
      )}
      <main
        className={`rise relative z-[1] mx-auto flex min-h-[100svh] w-full flex-1 flex-col gap-6 px-4 py-6 sm:gap-8 sm:px-6 sm:py-10 ${full ? "max-w-6xl" : wide ? "max-w-3xl" : "max-w-lg"}`}
      >
        <h1
          className={`font-display leading-[1.05] tracking-tight ${titleHidden ? "sr-only" : "text-[2.25rem] sm:text-5xl"}`}
        >
          {title}
        </h1>
        {children}
        <nav
          aria-label="About Toran"
          className="text-muted mt-auto flex flex-wrap gap-x-4 pt-6 text-base"
        >
          <Link
            href="/privacy"
            prefetch={false}
            className="inline-flex min-h-11 items-center underline"
          >
            Privacy
          </Link>
          <Link
            href="/terms"
            prefetch={false}
            className="inline-flex min-h-11 items-center underline"
          >
            Terms
          </Link>
          <Link
            href="/contact"
            prefetch={false}
            className="inline-flex min-h-11 items-center underline"
          >
            Contact
          </Link>
        </nav>
      </main>
    </>
  );
}
