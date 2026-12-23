# Toran design system: "Aarti skies"

Asked for by Milan in December 2026 ("a massive revamp of the website
design"), after "Midnight & Gold" read as calm but plain: pages of words
in boxes, and nothing to say what an event or a mandir is like
([decision 0052](docs/decisions/0052-aarti-skies.md)).

In the same month Milan found the type and icons "very AI designed" and
the pictures stagnant, and chose from samples: Yrsa, the Phosphor icons,
lists with drawn things and no boxes, and pictures that move
([decision 0053](docs/decisions/0053-type-icons-and-movement.md)).

**The idea:** a mandir's day is marked by its aartis, and each has its own
light. So Toran is coloured by the sky of the hour: violet and rose at
dawn, clear blue by day, indigo, magenta and saffron at dusk, deep blue at
night. Mandirs are drawn in the style their tradition builds in, every
festival has a poster, and every kind of event a thing of its own (a bell,
a dholak, a slate). The logo, the
midnight and the gold stay.

The site is for Hindu families of every age, and for mandir committees.
Every rule here serves three things: **easy to read, obvious what to
press, and never fussy.** Before changing how anything looks, check it
against this file. Use the token names in code, never raw values.

Looked at on a phone while choosing: Luma, Dice, Airbnb, Eventbrite, BAPS
London, the National Trust and Time Out. What the good ones share: a
picture on every card, one bold sans, one colour for the main button, days
and kinds as rows to swipe, and pages that start with what you came for.
UXKIN (a library of real websites) was not connected.

## Colour: each colour has one job

| Token (Tailwind name)      | Light                | Dark                 | Job                                                                                                          |
| -------------------------- | -------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------ |
| `bg`                       | `#fbf8f3`            | `#0e1026`            | Page background, and the header                                                                              |
| `surface`                  | `#ffffff`            | `#191c3a`            | Cards, the menu, inputs                                                                                      |
| `sunk`                     | `#f4eee4`            | `#13152e`            | Quiet panels, action tiles, hover on light                                                                   |
| `ink`                      | `#18182c`            | `#f3f1fa`            | Text and headings; a chosen chip or tab is filled with it                                                    |
| `muted`                    | `#56566c`            | `#b3b2cb`            | Secondary text                                                                                               |
| `press` ("saffron")        | `#f7a823`            | `#ffb938`            | **The main button**, everywhere, on light and on midnight, always with `on-press` text. Never text on light. |
| `peacock` ("indigo")       | `#2c3a9e`            | `#b0beff`            | Links and the focus ring                                                                                     |
| `date` ("rani")            | `#ad2160`            | `#ff9ec2`            | When something is: the date and time on every card                                                           |
| `night` ("midnight")       | `#17183f`            | `#1d2050`            | The footer, a festival's name beside its poster, one bold band to a page                                     |
| `night-accent` ("gold")    | `#ffc04d`            | same                 | Highlights and the focus ring on midnight                                                                    |
| `marigold`, `marigold-ink` | `#e0a032`, `#7d520a` | `#ebb457`, `#f0c878` | Small marks ("In 4 days"). `marigold` is never text on light.                                                |
| `kumkum`                   | `#b3261e`            | `#ff8a80`            | **Cancelled and errors only**                                                                                |
| `leaf-ink`, `leaf-tint`    | `#2a6428`, `#e7f2e4` | `#a6dca1`            | "Confirmed by the mandir"                                                                                    |

**The skies** (`.sky .sky-dawn`, `-day`, `-dusk`, `-night`, `-festival`):
three-colour gradients for pictures only, never behind paragraphs. White
headlines sit on the darker top of each. `lib/skies.ts` chooses
one from the hour (dawn from 4am, day from 10am, dusk from 4pm, night from
8pm, UK time); a festival has its own. `html[data-sky]` is the hour where
the visitor is, for the home page's welcome.

Some token names are older than the colours they hold: `peacock` is
indigo, `marigold` is gold. A high-contrast mode (in the menu) darkens text
and lines further. All text meets WCAG 2.2 AA (4.5:1, or 3:1 for large
text).

**Don't:** add new colours for a single element, use saffron or gold as
text on light, use red for anything but cancelled or errors, or put a
white symbol on a gradient square: it's what made lists look generated.

## Typography

- **Headings** (`font-display`): Yrsa, semibold (600), close-set: a serif
  drawn together with Rasa for Gujarati, and close to the letters of the
  wordmark. Gujarati headings are in Rasa, Hindi in Eczar, Tamil in Noto
  Serif Tamil. One weight each, and each script only on the pages in its
  language (`[data-page-lang]` in `globals.css`). Yrsa's letters are small
  for their size, so `app/layout.tsx` sets them 12% larger; sizes in the
  code are what they look like, not that.
- **Reading:** Mukta, 400 and 600 (bold is the 600); Gujarati, Hindi and
  Tamil read in Anek, from the same studio. The files in `assets/fonts`
  hold only the letters Toran writes. **17px minimum**, the iPhone's own
  default text size (the page's `1rem` is 17px; Larger, at the top of the
  menu, is 20px and Largest is 22.5px).
- **Wordmark:** "TORAN" in Marcellus, like letters carved over a doorway:
  a picture (`Wordmark`, `public/art/wordmark.svg`), so five letters don't
  fetch a font. Marcellus is used nowhere else on the site.
- **No small capitals over headings.** A label above a heading is a pale
  saffron pill in normal case.
- **Scale on laptops:** 17 (body) · 19 (lead) · 25 · 32 (day headings) ·
  38–51 (section headings) · 61–96 (page and home headlines).
- **Scale on phones** (under 640px; `app/globals.css` sets smaller
  Tailwind sizes there): 17 (body) · 18 (lead) · 22 (card titles) · 26–30
  (day and section headings) · 36–40 (page and home headlines), so a
  screen holds more than a title and one card.
- Line height 1.5 for reading and 1.0–1.15 for headlines. Keep lines to
  60–75 characters.

## Spacing and layout

- 4px base. Common steps: 8, 12, 16, 24, 32, 48, 64, 96 and 112.
- Page width: 88rem for wide pages (`wideClass`) and 48rem for reading
  pages.
- Sections: 64px apart on a phone, 96–112px on a laptop. Generous space
  is part of the look.
- Header: one row on the page's own background, always at the top. Once the page has scrolled it's a
  little see-through with the page blurred behind it; on a phone it slides
  away while you scroll down and comes back the moment you scroll up, so
  the page has the screen. A thin saffron line along its foot shows how far
  down the page you are. On a phone and an upright tablet (under 1024px),
  four labelled tabs sit along the bottom and never move; the pill behind
  the current one slides across. From 1024px (a sideways tablet, a
  laptop) the four places are in the header instead. The header row needs
  about 950px, so "My Toran" is just its icon below 1180px (a sideways
  iPad Air shows its name) and "Your account" below 1280px, each named
  for screen readers and on hover. Nothing in the header ever wraps onto
  a second line.
- **The four tabs** are What's on, Mandirs, Festivals and My Toran. Seva
  isn't a fifth: five labels at the 17px minimum don't fit a 375px phone.
  It's in the menu, on the home page, in My Toran and on every event that
  needs volunteers. Tab labels stay on one line (17px under 390px).
- Footer: a midnight band under its own garland, so a page ends as it
  began.
- **First screen on a phone:** what the page is for and its main action
  are both above the bar along the bottom. On the home page that's the
  headline and "Find events near me"; on What's on it's the days and kinds,
  then the first event; on an event, its picture, name, time, and "Add to
  calendar".
- **Content before explanations:** the home page shows festivals and
  what's coming up before "See how Toran works"; Festivals shows the
  season pages as a row of round posters, so the dates come next.
- **Everything you can tap is at least 44px tall** (chips, back links,
  footer links, the logo, "Log in"), with text no smaller than 17px.
- **Things that follow you:** a day's heading stays under the header
  while its events scroll past (`.sticks`), as does the committee page's
  section bar.
- **What's on, top to bottom:** where (one pill) and Filter, the days (Today,
  This weekend, then each date, with a dot where something is on), the kinds
  with their symbols, then how many events and List or Map. Nothing floats
  over the list.
- **Rows to swipe:** days, kinds and mandirs, and on a
  phone the six steps of "See how Toran works". Cards click into place, the next
  one peeks in at the edge, and dots show where you are.
- A page heading (`PageHeading`) is large, bold and on its own: no rule or
  ornament. Narrow pages (log in, your account, a form) stand before the
  home page's skyline, faint, from laptop size up.

## Shape and depth

- **Radius:** 999px for buttons, chips and tabs; 24px (`rounded-3xl`) for
  cards; 32px for big panels; 12–16px for tiles.
- **Shadows:** two only. `shadow-card` for cards at rest, `shadow-lift`
  for cards under the pointer and for the menu. Both are tinted midnight.

## Components

- **Primary button** (`buttonClass`): saffron, midnight text, pill shape,
  18–20px bold. **One per screen**, the same on light and on midnight.
- **Secondary button** (`quietButtonClass`): a 2px ink outline.
- **Action tiles** (`actionTileClass`): a grid of small labelled squares
  with an icon, under the main button (Follow, Directions, WhatsApp, Add to
  our plan, Read aloud).
- **Link:** indigo, bold; underlined inside a paragraph.
- **Chips and filters** (`chipClass`): white with a hairline border; the
  chosen one is filled ink.
- **Event row** (`EventCardView`), the same in every list, on the server and
  on the phone: under a fine line, like a printed programme, with no box of
  its own. Its picture (`EventPicture`: its festival's poster, or the drawn
  thing for its kind), then when, its name, and where. The whole row opens
  the event. **Each day runs in time order**, all-day events first
  (`inTimeOrder`).
- **Mandir card** (`MandirCard`, `MandirCover`): its own photo when the
  committee has added one, otherwise its drawing; name, town, what's next.
- **Festival poster** (`PosterCard`): the poster with its name, date and
  days to go on a dark foot. On a festival's or season's page the poster
  stands beside the name (`PosterHero`).
- **Festival stack** (`FestivalDeck`), on the home page: the next festivals
  to flick through, the front one moving; listed beside it on a laptop.
- **Event and mandir pages:** a wide picture with one card beside it holding
  everything you need to go (when, where, the main button, the tiles); on a
  phone the card follows the picture.
- **Sheets** (`components/sheet.tsx`): a form or a choice that comes up
  from the bottom of a phone when its button is pressed, with a handle,
  a title and a close button; Escape or a tap outside closes it. Used
  wherever a form would otherwise fill the screen before anyone needs it.
- **Cards** (`cardClass`): white, 24px radius, hairline border,
  `shadow-card`; they rise into view on scroll.
- **Focus:** a 3px indigo ring, 3px from the edge; gold on midnight; white
  over a picture (`.on-picture`).
- **Icons** (`components/icon.tsx`): Phosphor, in lines with a soft fill;
  its bold lines for small marks (an arrow, a tick, a cross). It has no
  diya, dholak or mandir, so those are drawn to match. One set everywhere,
  the committee and admin pages too: never draw one in a page. They're two
  small files (`assets/icons.svg`, the common ones, and `icons-more.svg`),
  built by `scripts/build-icons.py`, so an icon
  adds no code. **No emoji in the interface**
  (text people send on WhatsApp is the only exception).
- **Logo** (`Logo`, `ToranMark`): a T made of a toran with four hanging
  drops. Gold line work on midnight; on light, a midnight tile with gold.
  App icons are in `public/icons`.
- **Garland** (`.toran`): marigolds and mango leaves, as hung over a door.
  Over the home page's welcome and the foot of every page, and nowhere
  else.
- **Maps** (`components/uk-map.ts`, shared by the mandirs, What's on and
  Seva maps): a real street map (OpenFreeMap, drawn in the browser;
  decision 0019) in Toran's colours (`components/map-style.ts`): warm
  light land, soft blue water, green parks, white streets with grey
  edges and gold motorways; on a dark page the same map at night,
  midnight land and darker sea. No shops or cafés: the mandirs are the
  only places marked. One mandir is a midnight pin with a gold flame;
  several together are a midnight circle with a white edge, a gold ring
  and the number. Pins drop in one after another as the map opens, lift
  when pointed at or focused, and turn gold while chosen.
- **Using a map:** it never traps the page. Scrolling scrolls the page
  (Ctrl or ⌘ and scroll zooms, as on Google Maps); on a phone one finger
  scrolls the page and two move the map, and a short hint says so. Big
  44px buttons: zoom, full screen (where one finger moves it; Esc closes
  it) and back to the whole UK. A circle zooms in when tapped (Enter or
  Space from the keyboard). With a mouse, a pin's name shows as you
  point at it.
- **The mandir finder** (`/mandirs`, `components/directory-list.tsx`),
  like the best shop finders: one search box (a town, a postcode or a
  mandir's name) and "Near me" at the top; on a computer the list sits
  beside the map in one card, and on a phone "Map" and "List" are tabs.
  Each mandir in the list has its name (the way to its page), town and
  tradition, "Open now · until 8:30pm" in green or "Closed now · opens
  …", how far away once we know, and a "Show on map" button. Until the
  list is sorted by distance it's grouped by region under small sticky
  headings. Choosing a pin turns it gold, picks it out in the list (a
  marigold edge) and shows its card over the bottom of the map: name in
  the heading font, its picture, town, tradition and distance, open now, a
  saffron "See what's on" and Directions (Google Maps). Pointing at a mandir in
  the list lifts its pin; moving the map narrows the list to what's on
  it, nearest the middle first.

## Admin area

The admin pages (`/ops`) are a tool, so they look like one, in the same
colours and type:

- **Frame:** a midnight side bar on a laptop that stays put between pages
  (`components/ops-chrome.tsx`): the tools in three groups (Overview,
  Content, Messages), each with an icon,
  and a count where something is waiting. The page you're on is saffron. On a phone, the same menu opens from "Admin menu".
- **Pages** (`components/ops-page.tsx`): the tool's name large, one line
  on what it's for, then the work. Pages that answer the same question share
  one place in the menu and have tabs along the top: Numbers (Today, This
  week, By page) and Weekly emails (To families, To committees).
- **Dashboard:** what's waiting as four numbers you can tap (rani when
  there's something to do), then every tool as a card with what it does.
- The side bar only appears for an admin signed in with their second
  factor; anyone else sees the site's own header.

## Committee area

A mandir's own page for its committee (`/manage/<mandir>`), the full
width of the screen:

Made for a phone first: committees mostly use it on one, so every form
waits until it's wanted and nothing is wider than the screen.

- **Top:** the mandir's picture and name, its town and a link to its public page, then
  three equal parts that always fit: Events (this page), Seva, Numbers.
  Nothing scrolls sideways.
- **"Add events":** one full-width button. It opens a sheet that asks how
  (a photo of a poster, a pasted WhatsApp message, typing it in, ticking
  festivals or last year's events) and then shows only that way's form,
  with a back arrow to the choices.
- **To do:** one card of rows to tap, setup steps first (with "Set up 2
  of 3"), then what needs doing now. A row opens the part it's about.
- **Posters waiting for you**, when there are any.
- **Coming up:** one line per event (picture, date and name; tap to edit) and a
  "⋯" button for a sheet with Still on, Cancel, Duplicate, Add seva and
  Remove. The first six, then "Show more".
- **Share:** this week's message to send on WhatsApp or copy (the message
  itself a tap away), and the festival's picture and sheet.
- **Your mandir:** rows for Committee, Photo, Details, Your calendar and
  Recent changes, each opening its own sheet.
- **Sheets** (`components/sheet.tsx`): come up from the bottom of a phone,
  sit in the middle of a bigger screen, over a dimmed page. A link to a
  sheet's id (`#details`, `#add-event`) opens it; after sending its form
  it closes, or stays open to say what went wrong.
- On a laptop: two columns, adding and events on the left, sharing and
  the mandir on the right.
- **Its other pages:** Seva and Numbers are wide pages (Numbers shows its
  four totals in one row on a laptop); forms stay narrow.

## Motion

Pictures move; words and buttons don't, beyond the small things below.
Everything moves by CSS or plain JavaScript: Fancy Components and React
Bits were read for ideas, but both lean on libraries too heavy for the
speed budget.

- **Scroll:** sections and cards (`.reveal`) rise 48px into place as
  they enter the screen. They move but never fade, so text is at full
  contrast even halfway through. The animation is tied to scrolling (CSS
  `animation-timeline: view()`), not to a timer, and needs no
  JavaScript. Browsers without it just show the content.
- **Pages:** content rises 10px as a page opens (`.rise`, `.rise-list`).
- **Between pages:** what's on both pages moves from one to the other
  (`components/morph.tsx`, React's `<ViewTransition>`): an event's date
  tile and name grow from its card into the event page; a mandir's name
  moves from the list into its heading. The rest crossfades in 180ms;
  the header and the bar along the bottom stay still.
- **Scroll story:** on a laptop the home page keeps a phone on screen
  while six steps scroll past; its screen changes to the step in view and
  the button that step is about is outlined in gold, with a gentle tap
  (`components/home-story.tsx`). On a phone the six steps are cards in a
  row to swipe, each with its own phone. The phone is a picture; each
  step says in words what its button does and links to try it.
- **The welcome** (`components/skyline.tsx`): the sky of the hour over a
  street of terraces with three mandirs. The sun, or the moon, climbs to
  where it is at that hour as the page opens; saffron flags ripple, diyas
  flicker, birds cross once every half minute and stars twinkle at night.
  The headline's words rise into place one after another. All CSS.
- **Festival posters** (`components/moving-poster.tsx`): each comes to life
  its own way (kites go up, colours are thrown, dandiya meet, diyas are
  lit). The still drawing arrives first; the same file is put in as live
  SVG once it's near, so nothing more is downloaded. `scripts/draw-art.py`
  marks what moves (`moves("sway", …)`). **One at a time:** the front of the
  stack, or the poster at the top of a page. Posters in a grid stay still.
- **Following a mandir** (`lib/petals.ts`): its bell rings and marigold
  petals are thrown from the button, once, in two seconds.
- **Header and bars:** see "Spacing and layout". The header's slide,
  its blur and the progress line follow the scroll
  (`components/scroll-chrome.tsx` marks `<html>`; the line is CSS
  `animation-timeline: scroll()`).
- **Swiping:** in a row to swipe, cards at the edges sit a little smaller
  and settle to full size in the middle (`.swipe-settle`).
- **Opening things:** the menu slides in from the right while the page
  dims; the filter panel pops open from its button; folded cards grow to
  their height. Jumping to a part of a page glides there.
- **Pointer:** cards lift 3px (`.lift`) and their picture grows a little;
  buttons rise 1px under the pointer and press in when tapped.
- **Durations:** 200–450ms, easing `cubic-bezier(0.2, 0.7, 0.2, 1)`; a
  little spring (`cubic-bezier(0.3, 1.35, 0.5, 1)`) only for the tab
  pill.
- **Less movement:** everything above is off when the device asks for
  less motion, or when "Less movement" is on in Toran's own menu
  (`html[data-motion="less"]`; `wantsStill()` for what CSS can't stop).
  Anything that moves by itself for longer than five seconds must be
  stopped by both.
- **Cheap to run:** the home page's sky only slides and fades whole pieces
  (`transform`, `opacity`), so a phone's graphics chip does the work, and
  each loop is long with many beats in it, because a page is woken every
  time a loop starts over. Parts moving inside an SVG don't have this, so
  only one poster moves at a time. Never animate in a way that hides content from someone
  who can't scroll or animate.

## Imagery

Every list and page has a picture, and none of them pretends to be
something it isn't.

- **Mandirs:** their own photo when the committee has given one (exterior
  only, no people). Until then, a drawing in the style their tradition
  builds in: the north's shikhara (`nagara`), the south's gopuram
  (`dravida`), Swaminarayan and Vaishnava domes (`domes`), or a hall on an
  ordinary street (`hall`), under one of four skies. It's a picture of a
  kind of mandir, never described as that mandir's building.
- **Things** (`public/art/things`): one for each kind of event, in two flat
  tones lit from the left: a bell, a dholak, a book on its stand, a slate
  with ક, a thali, a serving bucket, a bat and ball, a diya; a marigold for
  anything else.
- **Festivals:** a poster each, of the thing the festival is known by (a
  diya, dandiya, a kite, a peacock feather, modak). Never a deity.
- **How they're made:** `scripts/draw-art.py` draws all of `public/art` as
  small SVGs (1–5 KB each). To change one, change the script and run it. A
  new festival needs a poster there and a line in `lib/skies.ts`.
- **Speed:** a page may download 350 KB in all (`tests/speed.ts`), so
  pictures below the first screen wait until they're near.

No stock photos and no AI-made pictures of people or deities.
