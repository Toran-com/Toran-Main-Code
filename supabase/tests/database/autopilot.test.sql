-- The autopilot control room (decision 0041): since when a source has
-- failed to be read is kept by the database, however the outcome is saved.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.mandirs (id, slug, name, town, region, status) values
  ('10000000-0000-0000-0000-000000000001', 'mandir-one', 'Mandir One', 'Harrow', 'London', 'listed');
insert into public.sources (id, mandir_id, kind, label, url) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'crawler', 'Website check', 'https://mandir-one.example/');

select is((select failing_since from public.sources), null, 'a new source isn''t failing');

update public.sources set last_outcome = 'unreachable';
select isnt((select failing_since from public.sources), null, 'a failed read starts the count');

update public.sources set failing_since = '2026-11-01';
update public.sources set last_outcome = 'blocked';
select is((select failing_since from public.sources), '2026-11-01'::timestamptz,
  'failing again keeps when it started');

update public.sources set last_outcome = 'none';
select is((select failing_since from public.sources), null,
  'a read that works, even finding nothing, ends it');

insert into public.mandir_calendars (mandir_id, url, last_outcome) values
  ('10000000-0000-0000-0000-000000000001', 'https://calendar.example/one.ics', 'unreachable');
select isnt((select failing_since from public.mandir_calendars), null,
  'calendars too');

select lives_ok(
  $$insert into public.job_runs (job, summary) values ('autopilot', '{"alerts": 0}')$$,
  'the control room''s runs are kept');

select * from finish();
rollback;
