import Link from "next/link";
import type { ReactNode } from "react";
import { EventFields } from "@/components/event-fields";
import { PosterDetails } from "@/components/poster-details";
import {
  buttonClass,
  pillButtonClass,
  pillPrimaryClass,
  quietButtonClass,
} from "@/components/ui";
import { clockLabel } from "@/lib/duplicates";
import { formatDay } from "@/lib/format";
import { POSTER_SOURCES, type Poster } from "@/lib/posters";
import type { Duplicate, OtherVersion } from "@/lib/review-queue";

// One thing waiting for review, for Toran (/ops/posters) and for a
// mandir's committee (its own page): what it says, a warning if it looks
// like something already there, and the buttons. "Fix details"
// (`fixHref`) reloads the page with this item's details open to correct
// (`fixing`) before publishing, or, where Toran can't publish, before the
// committee does. Only that one form is on the page. With `tickForm`, a
// tick box joins the item to that form, to publish several at once.
export function ReviewItem({
  id,
  mandirSlug,
  poster,
  duplicates,
  header,
  action,
  hidden = {},
  canPublish,
  fixHref,
  cancelHref,
  fixing,
  tickForm,
  waitReason,
  otherVersions = [],
}: {
  id: string;
  mandirSlug: string;
  poster: Poster;
  duplicates: Duplicate[];
  header?: ReactNode;
  action: (formData: FormData) => Promise<void>;
  hidden?: Record<string, string>;
  canPublish: boolean;
  fixHref: string;
  cancelHref: string;
  fixing: boolean;
  tickForm?: string;
  // Why Toran didn't post it straight away (lib/ai-checks.ts).
  waitReason?: string;
  otherVersions?: OtherVersion[];
}) {
  const fields = (
    <>
      <input type="hidden" name="poster" value={id} />
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  );
  const small = "px-4 py-2 text-base";
  const listed = duplicates.filter((d) => d.kind === "event");
  const sure = listed.find((d) => d.verdict === "same");
  // Look-alikes listed, but none surely the same: the reviewer says which.
  const maybeOnly = listed.length > 0 && !sure;
  return (
    <li
      id={`item-${id}`}
      className="border-line bg-surface shadow-card flex scroll-mt-24 flex-col gap-3 rounded-2xl border px-3.5 py-4 sm:p-5"
    >
      {header}
      <PosterDetails poster={poster} />
      {waitReason && (
        <p className="text-marigold-ink text-base">
          Waiting for you because {waitReason}.
        </p>
      )}
      {otherVersions.length > 0 && (
        <Versions
          mandirSlug={mandirSlug}
          poster={poster}
          versions={otherVersions}
        />
      )}
      {tickForm && !fixing && (
        <label className="flex items-center gap-3 self-start font-semibold">
          <input
            type="checkbox"
            name="poster"
            value={id}
            form={tickForm}
            className="accent-peacock size-6"
          />
          Tick to publish with the others
        </label>
      )}
      {duplicates.length > 0 && (
        <Likeness
          mandirSlug={mandirSlug}
          duplicates={duplicates}
          canPublish={canPublish}
          action={action}
          fields={fields}
        />
      )}
      {fixing ? (
        <form
          action={action}
          className="border-line flex flex-col gap-5 border-t pt-4"
        >
          <h3 className="text-lg font-bold">Fix the details</h3>
          {fields}
          <EventFields gujarati kinds values={poster} />
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="submit"
              name="decision"
              value={canPublish ? "edit-publish" : "edit"}
              className={`${buttonClass} ${small}`}
            >
              {canPublish ? "Save and publish" : "Save for the committee"}
            </button>
            <Link href={cancelHref} className="text-peacock underline">
              Cancel
            </Link>
          </div>
        </form>
      ) : (
        // Publish, fix or discard, side by side.
        <form action={action} className="flex flex-wrap items-center gap-2">
          {fields}
          {canPublish && (!maybeOnly || sure) && (
            <button
              type="submit"
              name="decision"
              value="publish"
              className={pillPrimaryClass}
            >
              {sure ? "Add what's new to it" : "Publish"}
            </button>
          )}
          <Link href={fixHref} className={pillButtonClass}>
            Fix details
          </Link>
          <button
            type="submit"
            name="decision"
            value="discard"
            className="text-kumkum inline-flex min-h-11 cursor-pointer items-center px-1 text-base font-semibold underline"
          >
            Discard
          </button>
        </form>
      )}
    </li>
  );
}

const clock = (time: string) => `, ${clockLabel(time)}`;

// What's already listed (or waiting) that this may be a copy of. A sure
// copy is never published twice: publishing adds anything new to the one
// listed. A possible copy waits for the reviewer to say: the same as one
// of these, or a different event.
// The same event told differently elsewhere (lib/agreement.ts), side by
// side with this one, so the reviewer can see which is right.
function Versions({
  mandirSlug,
  poster,
  versions,
}: {
  mandirSlug: string;
  poster: Poster;
  versions: OtherVersion[];
}) {
  const when = (date: string, time: string) =>
    `${formatDay(date)}${clock(time)}`;
  const dates = versions.some((v) => v.on === "date");
  const times = versions.some((v) => v.on === "time");
  return (
    <div
      role="note"
      className="border-marigold bg-marigold/10 flex flex-col gap-2 rounded-xl border-l-4 px-4 py-3"
    >
      <p className="font-semibold">
        Another version gives a different{" "}
        {dates && times ? "date or time" : dates ? "date" : "time"}
      </p>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
        <dt className="text-muted">This one says</dt>
        <dd className="font-semibold">
          {when(poster.date, poster.time)} · {poster.title}
        </dd>
        {versions.map((v) => (
          <div key={v.id} className="contents">
            <dt className="text-muted">
              {v.kind === "event"
                ? "On the page"
                : v.from
                  ? `Also waiting: ${POSTER_SOURCES[v.from].label}`
                  : "Also waiting"}
            </dt>
            <dd className="font-semibold">
              {when(v.date, v.time)} ·{" "}
              {v.kind === "event" ? (
                <Link
                  href={`/mandirs/${mandirSlug}/events/${v.id}`}
                  className="text-peacock underline"
                >
                  {v.title}
                </Link>
              ) : (
                v.title
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-base">
        Check which is right before publishing. If this one is wrong, fix it or
        discard it.
      </p>
    </div>
  );
}

function Likeness({
  mandirSlug,
  duplicates,
  canPublish,
  action,
  fields,
}: {
  mandirSlug: string;
  duplicates: Duplicate[];
  canPublish: boolean;
  action: (formData: FormData) => Promise<void>;
  fields: ReactNode;
}) {
  const listed = duplicates.filter((d) => d.kind === "event");
  const waiting = duplicates.filter((d) => d.kind === "queue");
  const sure = listed.find((d) => d.verdict === "same");
  const small = "px-4 py-2 text-base";
  const link = (d: Duplicate) => (
    <>
      <Link
        href={`/mandirs/${mandirSlug}/events/${d.id}`}
        className="text-peacock font-semibold underline"
      >
        {d.title}
      </Link>
      {clock(d.time)}
      {d.cancelled && " (cancelled)"}
    </>
  );
  return (
    <div
      role="note"
      className="border-marigold bg-marigold/10 flex flex-col gap-2 rounded-xl border-l-4 px-4 py-3"
    >
      {sure ? (
        <>
          <p className="font-semibold">Already on the page</p>
          <p>
            {link(sure)} is the same event.{" "}
            {sure.cancelled
              ? "The mandir has cancelled it: discard this, or restore that event if it's on again."
              : "Nothing is listed twice: publishing adds anything new from this one to it."}
          </p>
        </>
      ) : listed.length > 0 ? (
        <>
          <p className="font-semibold">This may already be on the page</p>
          <ul className="flex flex-col gap-2">
            {listed.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <span>{link(d)}</span>
                {canPublish && (
                  <form action={action}>
                    {fields}
                    <input type="hidden" name="same" value={d.id} />
                    <button
                      type="submit"
                      name="decision"
                      value="same"
                      className={`${quietButtonClass} ${small}`}
                    >
                      Same event: add what&apos;s new to it
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {canPublish && (
            <form action={action} className="flex flex-wrap items-center gap-2">
              {fields}
              <span className="text-muted text-base">Not the same?</span>
              <button
                type="submit"
                name="decision"
                value="different"
                className={`${quietButtonClass} ${small}`}
              >
                Publish as a different event
              </button>
            </form>
          )}
        </>
      ) : null}
      {waiting.length > 0 && (
        <p className="text-base">
          Also waiting:{" "}
          {waiting.map((d, i) => (
            <span key={d.id}>
              {i > 0 && "; "}&ldquo;{d.title}&rdquo;{clock(d.time)}
            </span>
          ))}
          . Publish one, and the others are then checked against it.
        </p>
      )}
    </div>
  );
}
