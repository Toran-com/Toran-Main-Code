import type { ReactNode } from "react";

// A symbol for each kind of event (lib/event-kinds.ts), on the same 24px
// grid and 2px line as Toran's other icons. Always beside, or standing for,
// the kind in words.
const PATHS: Record<string, ReactNode> = {
  // A diya.
  festival: (
    <>
      <path d="M12 3.2c2 2.4 2.7 4 2.7 5.2a2.7 2.7 0 0 1-5.4 0c0-1.2.7-2.8 2.7-5.2z" />
      <path d="M3 13.2h18c-.8 4.3-4.6 7-9 7s-8.2-2.7-9-7z" />
    </>
  ),
  // The bell rung at aarti.
  aarti: (
    <>
      <path d="M12 2.8v2.4M12 5.2c-3.6 0-5.4 2.6-5.4 6 0 3-.9 4.6-2.1 5.8h15c-1.2-1.2-2.1-2.8-2.1-5.8 0-3.4-1.8-6-5.4-6z" />
      <path d="M10 20a2.2 2.2 0 0 0 4 0" />
    </>
  ),
  // A dholak.
  bhajan: (
    <>
      <path d="M6.5 7.5C9.5 5 14.5 5 17.5 7.5M6.5 16.5c3 2.5 8 2.5 11 0" />
      <ellipse cx="6" cy="12" rx="2.6" ry="4.8" />
      <ellipse cx="18" cy="12" rx="2.6" ry="4.8" />
      <path d="M9 7.5 15 17M15 7 9 16.8" />
    </>
  ),
  // An open book.
  katha: (
    <path d="M12 6.8C9.6 5 6.4 4.6 3 5.4v12.8c3.4-.8 6.6-.4 9 1.4 2.4-1.8 5.6-2.2 9-1.4V5.4c-3.4-.8-6.6-.4-9 1.4zm0 0v12.8" />
  ),
  // A pencil and its line.
  class: (
    <>
      <path d="m4.5 15.5 10.7-10.7a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8L8.5 19.5l-5 1z" />
      <path d="m13.2 6.8 4 4M14 20.5h6.5" />
    </>
  ),
  // Two friends.
  youth: (
    <>
      <circle cx="8.5" cy="8" r="3" />
      <circle cx="16.8" cy="9.4" r="2.4" />
      <path d="M2.8 19.5c.6-3.6 2.9-5.4 5.7-5.4s5.1 1.8 5.7 5.4M15.6 14.6c2.8-.5 5 1.1 5.6 4.4" />
    </>
  ),
  // A heart in a hand.
  seva: (
    <>
      <path d="M12 12.4S7.4 9.8 7.4 6.6a2.5 2.5 0 0 1 4.6-1.3 2.5 2.5 0 0 1 4.6 1.3c0 3.2-4.6 5.8-4.6 5.8z" />
      <path d="M3 15.5h3.6l3 1.6h3.6a1.4 1.4 0 0 1 0 2.8H9.6M13.8 18.4l4.6-2.6a1.5 1.5 0 0 1 1.6 2.6l-4.7 2.9H8.2L3 19.6" />
    </>
  ),
  // A pot of food, steaming.
  community: (
    <>
      <path d="M4 11.5h16v2.8a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z" />
      <path d="M2.5 11.5h19M8.5 4.2c-.9 1.2.9 2.3 0 3.6M12 3.2c-.9 1.3.9 2.8 0 4.4M15.5 4.2c-.9 1.2.9 2.3 0 3.6" />
    </>
  ),
  // A marigold.
  other: (
    <>
      <circle cx="12" cy="12" r="2.4" />
      <path d="M12 9.6c-2.6-2.4-2-5.6 0-6.6 2 1 2.6 4.2 0 6.6zM12 14.4c2.6 2.4 2 5.6 0 6.6-2-1-2.6-4.2 0-6.6zM9.6 12c-2.4 2.6-5.6 2-6.6 0 1-2 4.2-2.6 6.6 0zM14.4 12c2.4-2.6 5.6-2 6.6 0-1 2-4.2 2.6-6.6 0z" />
    </>
  ),
};

export function KindIcon({
  kind,
  className = "size-6",
}: {
  kind: string;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[kind] ?? PATHS.other}
    </svg>
  );
}
