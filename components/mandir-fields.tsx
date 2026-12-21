import type { ReactNode } from "react";
import { CALENDARS, REGIONS } from "@/lib/mandir-form";
import { inputClass } from "@/components/ui";
import { HoursFields } from "@/components/hours-fields";
import { VisitingFields } from "@/components/visiting-fields";
import type { Json } from "@/lib/database.types";
import { readAartis, readSessions } from "@/lib/opening-hours";

const CALENDAR_NAMES: Record<(typeof CALENDARS)[number], string> = {
  gujarati: "Gujarati",
  north_indian: "North Indian",
  tamil: "Tamil",
  bengali: "Bengali",
  other: "Other",
};

type Values = {
  name?: string;
  town?: string;
  region?: string;
  postcode?: string | null;
  website?: string | null;
  live_url?: string | null;
  request_types?: string[] | null;
  donate_url?: string | null;
  phone?: string | null;
  tradition?: string | null;
  calendar?: string | null;
  charity_number?: string | null;
  getting_there?: string | null;
  facilities?: readonly string[];
  visiting_note?: string | null;
  opening_hours?: Json | null;
  aarti_times?: Json | null;
};

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-2">
      <span className="font-semibold">{label}</span>
      {hint && <span className="text-muted -mt-1 text-base">{hint}</span>}
      {children}
    </label>
  );
}

// The mandir details fields, shared by "add a mandir" and "edit".
export function MandirFields({ values = {} }: { values?: Values }) {
  return (
    <>
      <Field label="Name">
        <input
          name="name"
          required
          minLength={2}
          maxLength={160}
          defaultValue={values.name}
          className={inputClass}
        />
      </Field>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Town">
          <input
            name="town"
            required
            minLength={2}
            maxLength={80}
            defaultValue={values.town}
            className={inputClass}
          />
        </Field>
        <Field label="Region">
          <select
            name="region"
            required
            defaultValue={values.region ?? ""}
            className={inputClass}
          >
            <option value="" disabled>
              Choose…
            </option>
            {REGIONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Postcode">
          <input
            name="postcode"
            autoComplete="off"
            defaultValue={values.postcode ?? ""}
            className={inputClass}
          />
        </Field>
        <Field label="Public phone" hint="The mandir's own number only">
          <input
            name="phone"
            type="tel"
            defaultValue={values.phone ?? ""}
            className={inputClass}
          />
        </Field>
      </div>
      <Field label="Website">
        <input
          name="website"
          inputMode="url"
          defaultValue={values.website ?? ""}
          className={inputClass}
        />
      </Field>
      <Field
        label="YouTube / Livestream"
        hint="The mandir's YouTube channel, or where aarti or katha is streamed (Facebook, its own site)."
      >
        <input
          name="live_url"
          inputMode="url"
          defaultValue={values.live_url ?? ""}
          className={inputClass}
        />
      </Field>
      <Field
        label="Requests families can send"
        hint="Pujas, ceremonies or hall hire families can ask about through Toran, one per line (up to 8). Requests are emailed to the committee. Leave empty for none."
      >
        <textarea
          name="request_types"
          rows={3}
          defaultValue={(values.request_types ?? []).join("\n")}
          className={inputClass}
        />
      </Field>
      <Field
        label="Donation page"
        hint="The mandir's own page for giving: JustGiving, PayPal or a page on its own site. Shown as “Give to the mandir”. Toran only links to it."
      >
        <input
          name="donate_url"
          inputMode="url"
          defaultValue={values.donate_url ?? ""}
          className={inputClass}
        />
      </Field>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Tradition" hint="e.g. Swaminarayan (BAPS)">
          <input
            name="tradition"
            maxLength={120}
            defaultValue={values.tradition ?? ""}
            className={inputClass}
          />
        </Field>
        <Field label="Festival calendar">
          <select
            name="calendar"
            defaultValue={values.calendar ?? ""}
            className={inputClass}
          >
            <option value="">Not known</option>
            {CALENDARS.map((c) => (
              <option key={c} value={c}>
                {CALENDAR_NAMES[c]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Charity number">
        <input
          name="charity_number"
          maxLength={20}
          defaultValue={values.charity_number ?? ""}
          className={inputClass}
        />
      </Field>
      <Field
        label="Getting there"
        hint="Parking, entrance, nearest station or bus. No personal numbers."
      >
        <textarea
          name="getting_there"
          rows={3}
          maxLength={400}
          defaultValue={values.getting_there ?? ""}
          className={inputClass}
        />
      </Field>
      <HoursFields
        sessions={readSessions(values.opening_hours)}
        aartis={readAartis(values.aarti_times)}
      />
      <VisitingFields
        facilities={values.facilities}
        note={values.visiting_note}
      />
    </>
  );
}
