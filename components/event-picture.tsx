import { KindIcon } from "@/components/kind-icon";
import { eventSky, posterNamed } from "@/lib/skies";

// An event's picture (DESIGN.md): its festival's poster when it names one,
// otherwise the sky of the hour it starts with the symbol of its kind. So a
// list shows at a glance what's in the morning, what's in the evening and
// what each thing is. Decoration: the card says all of it in words.
export function EventPicture({
  title,
  kind,
  at,
  allDay,
  className = "",
  icon = "size-8",
}: {
  title: string;
  kind: string;
  at: string;
  allDay: boolean;
  // Its size and corners.
  className?: string;
  icon?: string;
}) {
  const poster = posterNamed(title);
  if (poster) {
    return (
      // A small drawing of ours, already as light as it can be.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={poster}
        alt=""
        loading="lazy"
        decoding="async"
        className={`shrink-0 object-cover ${className}`}
      />
    );
  }
  const sky = eventSky({ at, all_day: allDay, kind });
  return (
    <span
      aria-hidden="true"
      className={`sky sky-${sky} relative grid shrink-0 place-items-center overflow-hidden text-white ${className}`}
    >
      {/* The sun low at dawn and dusk, high by day; the moon at night. */}
      <span
        className={`absolute rounded-full bg-white/25 ${
          {
            dawn: "-bottom-[18%] left-[12%] size-[62%]",
            day: "-top-[16%] -right-[10%] size-[58%]",
            dusk: "right-[8%] -bottom-[22%] size-[70%]",
            night: "top-[10%] right-[10%] size-[26%] bg-white/45",
            festival: "top-1/2 left-1/2 size-[78%] -translate-1/2 bg-white/18",
          }[sky]
        }`}
      />
      <KindIcon kind={kind} className={`relative ${icon}`} />
    </span>
  );
}
