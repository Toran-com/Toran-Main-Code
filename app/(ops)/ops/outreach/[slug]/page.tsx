import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CopyText } from "@/components/copy-text";
import { FigureTile } from "@/components/ops-figures";
import { OpsPage } from "@/components/ops-page";
import { cardClass, Loading, Notice } from "@/components/ui";
import { requireToranAdmin } from "@/lib/auth";
import {
  emailMessage,
  mailtoLink,
  OUTREACH_DAYS,
  whatsappLink,
  whatsappMessage,
} from "@/lib/outreach";
import { loadOutreach, outreachLinks } from "@/lib/outreach-data";
import { pageTitle } from "@/lib/site";
import { createSessionClient } from "@/lib/supabase/session";

// One mandir's pitch (decision 0043): its numbers on Toran, a WhatsApp
// message and an email ready to copy or open, and a sheet to print. Toran
// sends nothing itself.

export const metadata: Metadata = {
  title: pageTitle("Pitch · Outreach · Admin"),
  robots: { index: false },
};

export default function PitchPage(props: PageProps<"/ops/outreach/[slug]">) {
  return (
    <Suspense
      fallback={
        <OpsPage title="Pitch">
          <Loading />
        </OpsPage>
      }
    >
      <Pitch {...props} />
    </Suspense>
  );
}

const messageClass =
  "border-line bg-sunk rounded-2xl border p-4 text-base whitespace-pre-wrap break-words";

async function Pitch({ params }: PageProps<"/ops/outreach/[slug]">) {
  const { slug } = await params;
  await requireToranAdmin(`/ops/outreach/${slug}`);
  await connection();
  const supabase = await createSessionClient();
  const mandirs = supabase ? await loadOutreach(supabase) : null;
  if (!mandirs) {
    return (
      <OpsPage title="Pitch">
        <Notice tone="error">
          Couldn&apos;t load the mandir&apos;s numbers.
        </Notice>
      </OpsPage>
    );
  }
  const m = mandirs.find((x) => x.slug === slug);
  if (!m) notFound();
  const links = outreachLinks(m.slug);
  const whatsapp = whatsappMessage(m, links);
  const email = emailMessage(m, links);

  return (
    <OpsPage
      title={m.name}
      intro={`${m.town}. What Toran already does for it, and a message to invite its committee. You send it; Toran doesn't.`}
      actions={
        <Link href="/ops/outreach" className="text-peacock font-semibold">
          ← All mandirs
        </Link>
      }
    >
      {m.committee > 0 && (
        <Notice>
          {m.committee === 1
            ? "Someone is already on its committee on Toran."
            : `${m.committee} people are already on its committee on Toran.`}
        </Notice>
      )}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <FigureTile
          label="Upcoming events"
          value={m.upcoming}
          note={m.fromWebsite ? `${m.fromWebsite} from its website` : undefined}
        />
        <FigureTile label={`Views, ${OUTREACH_DAYS} days`} value={m.views} />
        <FigureTile label="Following" value={m.followers} />
        <FigureTile label="Asked for it" value={m.asks} />
      </dl>

      <section
        aria-labelledby="whatsapp"
        className={`${cardClass} flex flex-col gap-3 p-5`}
      >
        <h2 id="whatsapp" className="text-xl font-bold">
          WhatsApp message
        </h2>
        <p className={messageClass}>{whatsapp}</p>
        <div className="flex flex-wrap items-center gap-4">
          <CopyText text={whatsapp} label="Copy the message" />
          <a
            href={whatsappLink(whatsapp)}
            target="_blank"
            rel="noreferrer"
            className="text-peacock font-semibold underline"
          >
            Open in WhatsApp
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      </section>

      <section
        aria-labelledby="email"
        className={`${cardClass} flex flex-col gap-3 p-5`}
      >
        <h2 id="email" className="text-xl font-bold">
          Email
        </h2>
        <p className="font-semibold">Subject: {email.subject}</p>
        <p className={messageClass}>{email.body}</p>
        <div className="flex flex-wrap items-center gap-4">
          <CopyText
            text={`${email.subject}\n\n${email.body}`}
            label="Copy the email"
          />
          <a
            href={mailtoLink(email)}
            className="text-peacock font-semibold underline"
          >
            Open in your email
          </a>
        </div>
      </section>

      <section
        aria-labelledby="sheet"
        className={`${cardClass} flex flex-col gap-3 p-5`}
      >
        <h2 id="sheet" className="text-xl font-bold">
          A sheet to leave at the mandir
        </h2>
        <p className="text-muted">
          One A4 page with these numbers and a QR code for the committee to
          join.
        </p>
        <Link
          href={`/ops/outreach/${m.slug}/print`}
          className="text-peacock self-start font-semibold underline"
        >
          Open the sheet to print
        </Link>
      </section>
    </OpsPage>
  );
}
