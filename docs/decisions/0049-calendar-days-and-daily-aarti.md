# 0049. Calendar days come off What's on, and special events come first

Date: 2026-12-16
Status: Accepted

## Context

Mandirs' websites list the days their calendar marks: every Ekadashi,
Purnima and Amavasya, Sankashti and Pradosham, a Gujarati calendar's
tithis ("Nom (Posh Sud)"), and a Vaishnava calendar's appearance days and
vratas. Toran put each one on as an all-day event. On 16 December a third
of all upcoming events (85 of 258) were days like these, and one mandir's
50 events were all of them. Nobody goes to "Punam (Maha Sud)" as an event,
and these days pushed the events people do go to further down.

Daily aarti (decision 0040) did the same within a day. What's on shows the
first few events of each day, by time, so every mandir's morning aarti
came before a festival or a katha that evening.

## Decision

- An **all-day** listing whose name is just such a day is a **calendar
  day** (`lib/calendar-days.ts`):
  - it isn't shown in What's on, on the home page, on season and town
    pages, in the weekly email or in the sitemap;
  - on the mandir's own page it's folded away under "Calendar days (N)",
    each one still opening its own page;
  - it stays in the mandir's calendar feed.
- A listing with a time ("Ekadashi bhajan, 7pm") is an event. So is a
  festival or occasion that shares a word: Guru Purnima, Ganesh
  Chaturthi, Ram Navami, Janmashtami, Karthigai Deepam, Vaikunta Ekadasi,
  Gita Jayanti, anything with puja, katha, bhajan, havan or a meal.
- Within each day, **special events come before everyday ones** (daily
  aarti, or anything repeating daily). This applies on What's on and the
  home page, whether sorted by time or by distance.

Nothing is deleted. A committee or Toran can still list a calendar day,
and if a mandir holds something on that day, it's listed with its time.

## Consequences

- What's on lists the events people can go to, and a festival isn't
  hidden behind ten aartis.
- The rule is a list of words. A new spelling of a calendar day stays on
  What's on until it's added; a new festival sharing a day's word needs
  adding to the occasions, or it's folded away.
