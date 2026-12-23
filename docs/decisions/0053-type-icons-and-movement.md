# 0053. New type and icons, drawn things, and pictures that move

Date: 2026-12-23
Status: Proposed (accepted when its pull request is merged)

## Context

Milan liked the new look ([0052](0052-aarti-skies.md)) but found the font and
some icons "very AI designed" and the pictures stagnant, and suggested two
collections of components to learn from: Fancy Components and React Bits.
On a page of working samples Milan chose a font, an icon set, a list of
events and which things should move.

What's on also laid a day out of time order (7:30pm, then 6pm, then
9:30am), because one-off events came before weekly ones
([0049](0049-calendar-days-and-daily-aarti.md)).

## Decision

- **Yrsa for headlines, Mukta for reading.** Yrsa was drawn together with
  Rasa for Gujarati. Hindi headlines are in Eczar and Tamil in Noto Serif
  Tamil. All are open fonts, kept in the repository, cut to the letters we
  use.
- **Phosphor icons everywhere**, with a diya, a dholak and a mandir drawn to
  match, in two small files the pages share. No icon is drawn in a page any more.
- **Events are rows with a drawn thing for their kind**, not cards with a
  white symbol on a gradient.
- **Pictures move:** the home page's sky, the festival poster in front of
  you, and a throw of petals on following a mandir. Ideas came from the two
  collections; the code is ours, because theirs needs animation libraries
  that would break the speed budget, and React Bits' licence has a
  condition on reselling its components.
- **"Less movement" in the menu**, beside text size, for anyone whose phone
  isn't set to ask for it.
- **Each day is laid out by the clock.** 0049 still decides _which_ of a
  long day's events are shown first; it no longer decides their order. Near
  a place, too, a day runs in time order, with each event's distance beside
  it, instead of nearest first.

## Consequences

- The speed budget is unchanged. The Latin fonts together are a fifth
  lighter than the two they replace; a Gujarati or Hindi page fetches about
  47 KB more than before for its headlines, and a Tamil one 15 KB.
- Phosphor (MIT) and the fonts (SIL Open Font License) can be used freely;
  the fonts' licences are beside them.
- A new icon has to be added to the sheet with `scripts/build-icons.py`.
- A new kind of event needs a drawn thing; until then it gets a marigold.
- Emails and their pictures keep their earlier fonts for now.
