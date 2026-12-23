import common from "@/assets/icons.svg";
import more from "@/assets/icons-more.svg";

// Toran's icons (DESIGN.md): Phosphor, a professional family, in lines with
// a soft fill, and three drawn to match (a diya, a dholak and a mandir).
// They're two small files, built by scripts/build-icons.py: the icons most
// pages show, and the rest. A phone keeps them, and an icon adds next to no
// code to a page. Always decoration beside words, so hidden from screen
// readers.
export const COMMON_ICONS = [
  "festival",
  "mandir",
  "bhajan",
  "aarti",
  "katha",
  "class",
  "youth",
  "seva",
  "community",
  "lotus",
  "pin",
  "calendar",
  "bookmark",
  "search",
  "menu",
  "close",
  "user",
  "right",
  "left",
  "check",
  "plus",
  "list",
  "map",
  "filter",
] as const;
export const MORE_ICONS = [
  "calendar-add",
  "clock",
  "morning",
  "sun",
  "moon",
  "locate",
  "heart",
  "parking",
  "shoes",
  "prasad",
  "children",
  "cleaning",
  "welcome",
  "clothes",
  "eye",
  "camera",
  "follow",
  "following",
  "gear",
  "down",
  "arrow-down",
  "more",
  "stop",
  "speaker",
  "phone",
  "globe",
  "video",
  "link",
  "whatsapp",
  "share",
  "help",
  "warning",
  "undo",
  "message",
  "write",
  "table",
  "mail",
  "send",
  "website",
  "document",
  "print",
  "megaphone",
  "done",
  "grid",
  "inbox",
  "copy",
  "language",
  "chart",
  "target",
  "pulse",
] as const;
export type IconName =
  (typeof COMMON_ICONS)[number] | (typeof MORE_ICONS)[number];

const COMMON = new Set<string>(COMMON_ICONS);

export function Icon({
  name,
  className = "size-6",
}: {
  name: IconName;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 256 256"
      fill="currentColor"
      className={`shrink-0 ${className}`}
    >
      <use href={`${(COMMON.has(name) ? common : more).src}#${name}`} />
    </svg>
  );
}

// The icon for each kind of event (lib/event-kinds.ts).
const KINDS = new Set<string>([
  "festival",
  "aarti",
  "bhajan",
  "katha",
  "class",
  "youth",
  "seva",
  "community",
] satisfies IconName[]);

export function KindIcon({
  kind,
  className,
}: {
  kind: string;
  className?: string;
}) {
  return (
    <Icon
      name={KINDS.has(kind) ? (kind as IconName) : "lotus"}
      className={className}
    />
  );
}
