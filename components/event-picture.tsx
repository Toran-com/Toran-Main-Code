import { posterNamed, thingFor } from "@/lib/skies";

// An event's picture in a list (DESIGN.md): its festival's poster when it
// names one, otherwise a small drawn thing for its kind, such as the bell
// for an aarti or a dholak for a bhajan. Decoration: the row says all of it
// in words.
export function EventPicture({
  title,
  kind,
  className = "",
}: {
  title: string;
  kind: string;
  // Its size.
  className?: string;
}) {
  const poster = posterNamed(title);
  return (
    // A small drawing of ours, already as light as it can be.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={poster ?? thingFor(kind)}
      alt=""
      loading="lazy"
      decoding="async"
      className={`thing shrink-0 ${poster ? "rounded-xl object-cover" : "object-contain"} ${className}`}
    />
  );
}
