-- One event, told by two sources (decision 0039): when a website, a
-- poster or a message gives just what another source is waiting with,
-- Toran posts the waiting copy. This says which source confirmed it.

alter table public.event_claims
  add column confirmed_by text
    check (confirmed_by in ('whatsapp', 'email', 'printed', 'facebook', 'website', 'visitor'));

comment on column public.event_claims.confirmed_by is
  'The source that gave just this event too (the same name, day and time), so Toran posted it without a person checking it (decision 0039, lib/agreement.ts). Null when it was posted, or waits, for any other reason.';
