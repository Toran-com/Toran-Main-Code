import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { OpsPage } from "@/components/ops-page";
import { cardClass, Loading, Notice } from "@/components/ui";
import { requireToranAdmin } from "@/lib/auth";
import { OUTREACH_DAYS, outreachOrder } from "@/lib/outreach";
import { loadOutreach } from "@/lib/outreach-data";
import { pageTitle } from "@/lib/site";
import { createSessionClient } from "@/lib/supabase/session";

// The outreach kit (decision 0043): every mandir with no committee yet,
// those Toran already does most for first, each with a ready-made pitch.

export const metadata: Metadata = {
  title: pageTitle("Outreach · Admin"),
  robots: { index: false },
};

export default function OutreachPage(props: PageProps<"/ops/outreach">) {
  return (
    <OpsPage
      title="Outreach"
      intro="Mandirs to invite, those Toran already does most for first. Each has a message ready for you to send, and a sheet to print. Toran sends nothing itself."
    >
      <Suspense fallback={<Loading />}>
        <Outreach {...props} />
      </Suspense>
    </OpsPage>
  );
}

async function Outreach({ searchParams }: PageProps<"/ops/outreach">) {
  await requireToranAdmin("/ops/outreach");
  await connection();
  const all = (await searchParams).show === "all";
  const supabase = await createSessionClient();
  const mandirs = supabase ? await loadOutreach(supabase) : null;
  if (!mandirs) {
    return <Notice tone="error">Couldn&apos;t load the mandirs.</Notice>;
  }
  const list = outreachOrder(mandirs, { all });
  const waiting = mandirs.filter((m) => m.committee === 0).length;

  return (
    <>
      <nav aria-label="Which mandirs" className="flex flex-wrap gap-2">
        {[
          {
            href: "/ops/outreach",
            label: `No committee yet (${waiting})`,
            on: !all,
          },
          {
            href: "/ops/outreach?show=all",
            label: `All (${mandirs.length})`,
            on: all,
          },
        ].map((f) => (
          <Link
            key={f.href}
            href={f.href}
            aria-current={f.on ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-base font-semibold no-underline ${f.on ? "border-peacock bg-peacock text-on-peacock" : "border-line-strong text-ink"}`}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      {list.length ? (
        <ul className="flex flex-col gap-3">
          {list.map((m) => (
            <li
              key={m.slug}
              className={`${cardClass} flex flex-wrap items-center justify-between gap-3 p-4`}
            >
              <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-1">
                <span className="font-semibold">
                  {m.name}
                  <span className="text-muted font-normal">, {m.town}</span>
                </span>
                <span className="text-muted text-base">
                  {[
                    `${m.upcoming} upcoming ${m.upcoming === 1 ? "event" : "events"}`,
                    `${m.views.toLocaleString("en-GB")} views in ${OUTREACH_DAYS} days`,
                    ...(m.followers ? [`${m.followers} following`] : []),
                    ...(m.asks ? [`${m.asks} asked for it`] : []),
                    ...(m.hasTimes ? ["times shown"] : []),
                    ...(m.committee ? [`${m.committee} on its committee`] : []),
                    ...(!m.website ? ["no website"] : []),
                  ].join(" · ")}
                </span>
              </div>
              <Link
                href={`/ops/outreach/${m.slug}`}
                className="bg-peacock text-on-peacock hover:bg-peacock-deep inline-flex min-h-11 items-center rounded-full px-4 py-1.5 text-base font-semibold no-underline"
              >
                Pitch<span className="sr-only">: {m.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Notice tone="success">Every mandir has a committee.</Notice>
      )}
    </>
  );
}
