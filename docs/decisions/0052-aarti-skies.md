# 0052. A new look: "Aarti skies"

Date: 2026-12-21
Status: Accepted. Type, icons and event cards changed by [0053](0053-type-icons-and-movement.md)

## Context

Since November Toran has looked like "Midnight & Gold": midnight bands, a
carved-stone serif and white boxes of words. A review of every page in
December, as an older visitor and as a younger one, found it calm but plain.
What's on was a column of near-identical text; a mandir's page didn't look
like a mandir; nothing showed at a glance that one event was an evening
bhajan and the next a children's class. The headline serif has no Gujarati,
Hindi or Tamil, so those pages looked less finished than the English. Milan
asked for a full redesign.

Most mandirs have given no photo, and there are rules worth keeping: no
stock photos, and no AI-made pictures of people or deities.

## Decision

- **Colour from the hours of the aarti.** Each event's picture is the sky at
  the hour it starts, with a symbol for its kind.
- **Drawings we made ourselves** (`scripts/draw-art.py`): mandirs in four
  styles of building, and a poster for each festival. A committee's own
  photo always replaces the drawing.
- **Anek for headlines**, one Indian family for all four languages; Mulish
  for reading. Marcellus stays in the name only.
- **One saffron main button**, the same on every page.
- **Every list is made of the same picture cards**, and a page starts with
  what people came for. What's on has its days and kinds in the open, not
  in a panel.
- Everything people could do before, they still can, at the same addresses.
  In the admin area, three pages of numbers share one place in the menu, as
  do the two weekly emails.

The rules are in `DESIGN.md`.

## Consequences

- The speed budget (250 KB of code, 350 KB in all) is unchanged. To stay in
  it, headlines fetch one weight, other scripts are fetched only where
  they're written, and parts of My Toran load once a phone has something in
  them.
- A drawing could be taken for a mandir's real building. It's never
  described as one, and adding a photo is one of the committee's rows.
- A new festival needs a poster; until it has one it gets the general one.
- The pictures shown under a shared link follow the new look. Emails keep
  their earlier headline font for now, with the same logo.
