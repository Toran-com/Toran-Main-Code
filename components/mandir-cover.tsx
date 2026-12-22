import { photoSrcSet, photoUrl } from "@/lib/mandir-photo";
import { mandirCover } from "@/lib/skies";

// A mandir's picture: its own photo when it's given one, otherwise a
// drawing in the style its tradition builds in (lib/skies.ts), so no page
// is only words. Decoration beside the mandir's name.
export function MandirCover({
  mandir,
  className = "",
  eager = false,
  sizes = "20rem",
}: {
  mandir: {
    slug: string;
    name: string;
    tradition?: string | null;
    photo_path?: string | null;
  };
  className?: string;
  // At the top of a page: fetched straight away.
  eager?: boolean;
  // How wide it's shown, to fetch the photo that fits.
  sizes?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={
        (mandir.photo_path && photoUrl(mandir.photo_path, 640)) ||
        mandirCover(mandir)
      }
      srcSet={
        (mandir.photo_path && photoSrcSet(mandir.photo_path)) || undefined
      }
      sizes={mandir.photo_path ? sizes : undefined}
      alt=""
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
      className={`bg-sunk object-cover ${className}`}
    />
  );
}
