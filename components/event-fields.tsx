import { inputClass } from "@/components/ui";
import type { EventInput } from "@/lib/event-form";
import { EVENT_KINDS } from "@/lib/event-kinds";
import {
  EVENT_LANGUAGES,
  languageLabel,
  MAX_EVENT_LANGUAGES,
} from "@/lib/event-languages";
import { londonDate } from "@/lib/format";

// The details of an event: used by a committee adding or editing an event
// and by Toran typing up a forwarded poster. Committees can also give the
// name and description in Gujarati, say what kind of event it is, and
// give its cost and whether to book first (`tickets`), and where it's
// held if not in the usual hall (`place`), and the languages it's in
// (`languages`). "values" fills the fields in, when editing.
export function EventFields({
  gujarati = false,
  kinds = false,
  tickets = false,
  place = false,
  languages = false,
  values,
}: {
  gujarati?: boolean;
  kinds?: boolean;
  tickets?: boolean;
  place?: boolean;
  languages?: boolean;
  values?: EventInput;
}) {
  return (
    <>
      <label className="flex flex-col gap-2">
        <span className="font-semibold">What&apos;s happening?</span>
        <input
          name="title"
          defaultValue={values?.title}
          required
          minLength={2}
          maxLength={120}
          placeholder="e.g. Diwali celebrations"
          className={inputClass}
        />
      </label>
      {kinds && (
        <label className="flex flex-col gap-2">
          <span className="font-semibold">What kind of event?</span>
          <select
            name="kind"
            defaultValue={values?.kind ?? "other"}
            className={inputClass}
          >
            {Object.entries(EVENT_KINDS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="flex flex-col gap-2">
        <span className="font-semibold">Date</span>
        <input
          name="date"
          type="date"
          defaultValue={values?.date}
          required
          min={londonDate()}
          className={inputClass}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-2">
          <span className="font-semibold">Starts</span>
          <input
            name="time"
            type="time"
            defaultValue={values?.time}
            className={inputClass}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-2">
          <span className="font-semibold">Ends (optional)</span>
          <input
            name="end_time"
            type="time"
            defaultValue={values?.end_time}
            className={inputClass}
          />
        </label>
      </div>
      <p className="text-muted -mt-3 text-base">
        Leave both times empty for an all-day event.
      </p>
      {/* Repeating: one tick, then how often. It's listed for a year from
          the first date; a last date sooner is there for a festival's run
          of nights. "How often" only shows (and only counts) once ticked
          (lib/event-form.ts, eventInputFrom). */}
      <div className="group/repeat flex flex-col gap-3">
        {/* Sent whether or not the box is ticked, so an unticked box
            means "doesn't repeat". */}
        <input type="hidden" name="repeats" value="no" />
        <label className="flex items-start gap-3 font-semibold">
          <input
            type="checkbox"
            name="repeats"
            value="yes"
            defaultChecked={!!values?.repeat && values.repeat !== "none"}
            className="accent-peacock mt-1 size-5 shrink-0"
          />
          It repeats (a weekly aarti, a class, a festival&apos;s nights)
        </label>
        <div className="border-line hidden flex-col gap-3 border-l-2 pl-4 group-has-[[name=repeats]:checked]/repeat:flex">
          <label className="flex flex-col gap-2">
            <span className="font-semibold">How often?</span>
            <select
              name="repeat"
              defaultValue={
                values?.repeat && values.repeat !== "none"
                  ? values.repeat
                  : "weekly"
              }
              className={inputClass}
            >
              <option value="daily">Every day</option>
              <option value="weekly">Every week</option>
              <option value="fortnightly">Every other week</option>
              <option value="monthly">Once a month (e.g. 2nd Saturday)</option>
              <option value="monthly-last">
                Once a month, the last one (e.g. last Friday)
              </option>
            </select>
          </label>
          <p className="text-muted -mt-1 text-base">
            It&apos;s listed for a year from the first date. You can change or
            remove it any time.
          </p>
          <details open={!!values?.until}>
            <summary className="text-peacock w-fit cursor-pointer py-2.5 text-base font-semibold">
              Stops sooner? (optional)
            </summary>
            <label className="mt-2 flex flex-col gap-2">
              <span className="font-semibold">Last day</span>
              <input
                name="until"
                type="date"
                defaultValue={values?.until}
                className={inputClass}
              />
            </label>
          </details>
        </div>
      </div>
      <details className="flex flex-col gap-2" open={!!values?.summary}>
        <summary className="cursor-pointer py-2.5 font-semibold">
          Add a short description (optional)
        </summary>
        <textarea
          name="summary"
          defaultValue={values?.summary}
          maxLength={280}
          rows={3}
          aria-label="Short description"
          placeholder="e.g. Garba from 8pm, prasad after aarti. All welcome."
          className={`${inputClass} mt-2`}
        />
      </details>
      {place && (
        <details
          className="flex flex-col gap-2"
          open={
            !!(
              values?.location_note ||
              values?.venue_name ||
              values?.venue_postcode
            )
          }
        >
          <summary className="cursor-pointer py-2.5 font-semibold">
            Add a room, or a place away from the mandir (optional)
          </summary>
          <div className="mt-2 flex flex-col gap-4">
            <label className="flex flex-col gap-2">
              <span className="font-semibold">Room or hall</span>
              <input
                name="location_note"
                defaultValue={values?.location_note}
                maxLength={160}
                placeholder="e.g. Main hall, enter by the side gate"
                className={inputClass}
              />
            </label>
            <p className="text-muted text-base">
              Held away from the mandir, such as a hired hall or a park? Give
              the place and its postcode, and directions will take people there.
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[2fr_1fr]">
              <label className="flex flex-col gap-2">
                <span className="font-semibold">Name of the place</span>
                <input
                  name="venue_name"
                  defaultValue={values?.venue_name}
                  maxLength={120}
                  placeholder="e.g. Harrow Leisure Centre"
                  className={inputClass}
                />
              </label>
              <label className="flex flex-col gap-2">
                <span className="font-semibold">Its postcode</span>
                <input
                  name="venue_postcode"
                  defaultValue={values?.venue_postcode}
                  maxLength={10}
                  autoCapitalize="characters"
                  className={inputClass}
                />
              </label>
            </div>
          </div>
        </details>
      )}
      {tickets && (
        <details
          className="flex flex-col gap-2"
          open={!!(values?.cost_note || values?.tickets || values?.tickets_url)}
        >
          <summary className="cursor-pointer py-2.5 font-semibold">
            Add the cost or tickets (optional)
          </summary>
          <div className="mt-2 flex flex-col gap-4">
            <label className="flex flex-col gap-2">
              <span className="font-semibold">Cost</span>
              <input
                name="cost_note"
                defaultValue={values?.cost_note}
                maxLength={80}
                placeholder="e.g. Free, or £10 adults, children free"
                className={inputClass}
              />
            </label>
            <label className="flex items-center gap-3 font-semibold">
              <input
                type="checkbox"
                name="tickets"
                value="needed"
                defaultChecked={values?.tickets === "needed"}
                className="accent-peacock size-6"
              />
              People need to book or get a ticket first
            </label>
            <label className="flex flex-col gap-2">
              <span className="font-semibold">Where to book (optional)</span>
              <input
                name="tickets_url"
                inputMode="url"
                maxLength={300}
                defaultValue={values?.tickets_url}
                placeholder="https://"
                className={inputClass}
              />
            </label>
            <p className="text-muted text-base">
              Leave the link empty if people book by phone or at the mandir.
            </p>
          </div>
        </details>
      )}
      {languages && (
        <details
          className="flex flex-col gap-2"
          open={!!values?.languages?.length}
        >
          <summary className="cursor-pointer font-semibold">
            Say what language it&apos;s in (optional)
          </summary>
          <fieldset className="mt-2 flex flex-col gap-3">
            <legend className="text-muted mb-2 text-base">
              Families can look for events in their language. Tick up to{" "}
              {MAX_EVENT_LANGUAGES}.
            </legend>
            <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
              {EVENT_LANGUAGES.map((code) => (
                <label key={code} className="flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    name="languages"
                    value={code}
                    defaultChecked={values?.languages?.includes(code)}
                    className="accent-peacock size-6"
                  />
                  {languageLabel(code)}
                </label>
              ))}
            </div>
          </fieldset>
        </details>
      )}
      {gujarati && (
        <details
          className="flex flex-col gap-2"
          open={!!(values?.title_gu || values?.summary_gu)}
        >
          <summary className="cursor-pointer py-2.5 font-semibold">
            Add the name and description in Gujarati (optional)
          </summary>
          <div className="mt-2 flex flex-col gap-3">
            <label className="flex flex-col gap-2">
              <span className="font-semibold">Name in Gujarati</span>
              <input
                name="title_gu"
                defaultValue={values?.title_gu}
                lang="gu"
                minLength={2}
                maxLength={120}
                placeholder="દા.ત. દિવાળી ઉજવણી"
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-2">
              <span className="font-semibold">Description in Gujarati</span>
              <textarea
                name="summary_gu"
                defaultValue={values?.summary_gu}
                lang="gu"
                maxLength={280}
                rows={3}
                className={inputClass}
              />
            </label>
            <p className="text-muted text-base">
              Shown under the English, for anyone who reads Gujarati.
            </p>
          </div>
        </details>
      )}
    </>
  );
}
