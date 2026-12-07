import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Toran } from "@/components/ornaments";
import { PrintButton } from "@/components/print-button";
import { Loading, Notice } from "@/components/ui";
import { requireToranAdmin } from "@/lib/auth";
import { WHAT_JOINING_GIVES, whatToranDoes } from "@/lib/outreach";
import { loadOutreach, outreachLinks } from "@/lib/outreach-data";
import { qrPath } from "@/lib/qr";
import { pageTitle } from "@/lib/site";
import { createSessionClient } from "@/lib/supabase/session";

// The outreach kit's sheet (decision 0043): one A4 page for a Toran admin
// to leave at a mandir, saying what Toran already does for it, with a QR
// code for its committee to join.

export const metadata: Metadata = {
  title: pageTitle("Print: your page on Toran"),
  robots: { index: false },
};

export default function OutreachSheetPage(
  props: PageProps<"/ops/outreach/[slug]/print">,
) {
  return (
    <Suspense fallback={<Loading />}>
      <Sheet {...props} />
    </Suspense>
  );
}

async function Sheet({ params }: PageProps<"/ops/outreach/[slug]/print">) {
  const { slug } = await params;
  await requireToranAdmin(`/ops/outreach/${slug}/print`);
  await connection();
  const supabase = await createSessionClient();
  const mandirs = supabase ? await loadOutreach(supabase) : null;
  if (!mandirs) {
    return (
      <Notice tone="error">
        Couldn&apos;t load the mandir&apos;s numbers.
      </Notice>
    );
  }
  const m = mandirs.find((x) => x.slug === slug);
  if (!m) notFound();
  const links = outreachLinks(m.slug);
  const qr = qrPath(links.join);

  return (
    <>
      <div className="flex flex-col gap-3 print:hidden">
        <Link
          href={`/ops/outreach/${m.slug}`}
          className="text-peacock self-start font-semibold"
        >
          ← Back to the pitch
        </Link>
        <p className="text-muted">
          One A4 page to leave at the mandir. The QR code takes its committee to
          join Toran with this mandir already chosen.
        </p>
        <PrintButton label="Print this page" />
      </div>

      <article className="flex flex-col gap-6 [print-color-adjust:exact]">
        <header className="flex flex-col gap-1">
          <Toran />
          <p className="text-marigold-ink pt-4 text-base font-semibold tracking-[0.12em] uppercase">
            Already on Toran
          </p>
          <h1 className="font-display text-5xl leading-[1.05] tracking-tight">
            {m.name}
          </h1>
          <p className="text-muted text-xl">
            Toran is a free website that shows what&apos;s on at Hindu mandirs
            across the UK, so more families find your events.
          </p>
        </header>

        <ul className="flex flex-col gap-2 text-xl">
          {whatToranDoes(m).map((line) => (
            <li key={line} className="border-peacock border-l-4 pl-4">
              {line}
            </li>
          ))}
        </ul>

        <section className="flex flex-col gap-2">
          <h2 className="text-2xl font-bold">
            When someone on your committee joins, you can
          </h2>
          <ul className="flex list-disc flex-col gap-1 pl-6 text-lg">
            {WHAT_JOINING_GIVES.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
          <p className="text-lg">
            It takes two minutes, and it&apos;s free, with no adverts and no
            tracking of anyone.
          </p>
        </section>

        <footer className="flex break-inside-avoid items-center gap-5">
          <svg
            viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`}
            role="img"
            aria-label={`QR code for ${links.join}`}
            className="size-36 shrink-0 bg-white"
            shapeRendering="crispEdges"
          >
            <path d={qr.d} fill="#000" />
          </svg>
          <div className="flex flex-1 flex-col gap-1">
            <p className="text-lg font-semibold">
              Scan to join and look after {m.name}&apos;s page.
            </p>
            <p className="text-muted break-all">{links.join}</p>
          </div>
        </footer>
      </article>
    </>
  );
}
