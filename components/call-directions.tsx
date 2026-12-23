import { Icon } from "@/components/icon";
import { actionTileClass } from "@/components/ui";
import { pageT } from "@/lib/i18n/page";

// Directions to the mandir in the phone's maps app, by its name and
// postcode; null without a postcode.
export function directionsTo(mandir: {
  name: string;
  postcode: string | null;
}): string | null {
  return mandir.postcode
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${mandir.name} ${mandir.postcode}`,
      )}`
    : null;
}

// The two things people most often want before setting off, as big
// buttons side by side: directions, and a call to the mandir (its number
// shown, so you know who you're ringing). Either can be missing. For an
// event held elsewhere, directions go to that `place` instead.
export function CallAndDirections({
  mandir,
  place,
}: {
  mandir: { name: string; postcode: string | null; phone: string | null };
  place?: { name: string; postcode: string };
}) {
  const t = pageT();
  const directions = directionsTo(place ?? mandir);
  const phone = mandir.phone;
  if (!directions && !phone) return null;
  return (
    <>
      {directions && (
        <a href={directions} rel="noopener" className={actionTileClass}>
          <Icon name="pin" className="size-5" />
          {t("mandir.directions")}
        </a>
      )}
      {phone && (
        <a
          href={`tel:${phone.replace(/\s/g, "")}`}
          aria-label={t("mandir.callNumber", { name: mandir.name, phone })}
          className={actionTileClass}
        >
          <Icon name="phone" className="size-5" />
          {t("mandir.call")}
        </a>
      )}
    </>
  );
}
