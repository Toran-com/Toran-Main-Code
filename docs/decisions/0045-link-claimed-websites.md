# 0045. Toran links committees' websites too, unless they say stop

Date: 2026-12-11
Status: Accepted

## Context

Decision 0042 had Toran link the website of every mandir with no committee
and leave mandirs with a committee to link their own. Few committees had
done so. Their websites were still checked by the older nightly website
check, which puts what it finds in the review queue for a person. That added
about 20 events a night to a queue nobody was working through.

On 11 December 2026 Milan asked for those websites to be linked as well.
There isn't yet a base of committees to do it, and the aim is that nobody
has to.

## Decision

Each night Toran links the website of any listed or claimed mandir that has
a website and no link yet, the same way as for a mandir with no committee
(`linked_by_toran`, events going on straight away, posters and pages read).
What it puts on says "From the mandir's website" until the committee checks
it.

A committee that presses "Stop reading my website" is remembered in
`website_declines`. Toran doesn't link that website again unless the
committee links it themselves, which clears the record. A committee can also
link it themselves (it's theirs then), untick "Put events straight away", or
take any event off from "What Toran did for you".

## Consequences

- The older nightly check runs out of websites to queue: every mandir
  website is now read by the website job, which publishes what passes and
  follows changes.
- A committee's page can change overnight without anyone on the committee
  acting. This is limited to what the mandir itself publishes on its own
  website, it's marked as such, it can be undone, and the committee can stop
  it.
- This supersedes the part of decision 0042 that said Toran never links a
  committee's website.
