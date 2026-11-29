-- Measuring accuracy from real use (decision 0034): what Toran read is
-- kept as read; a person correcting an event Toran made is noted (which
-- details, not who); Toran's own jobs and the committee's own events
-- aren't; and only the committee and Toran admins see the notes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'member@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'stranger@example.com');
insert into public.mandirs (id, slug, name, town, region, status) values
  ('10000000-0000-0000-0000-000000000001', 'mandir-one', 'Mandir One', 'Harrow', 'London', 'claimed');
insert into public.mandir_admins (mandir_id, user_id) values
  ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.events (id, mandir_id, title, starts_at, status, origin) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'Bhajan Sandya', '2027-01-09 19:00+00', 'published', 'website'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
   'Committee meeting', '2027-01-10 19:00+00', 'published', 'mandir'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001',
   'Diwali', '2027-01-11 19:00+00', 'published', 'poster');
insert into public.event_claims (id, mandir_id, proposed) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   '{"title":"Navratri Garba","date":"2027-10-01","time":"19:30","summary":"","repeat":"none","until":"","from":"website","link":""}');

select is((select read ->> 'time' from public.event_claims), '19:30',
  'what Toran read is kept with the claim');
update public.event_claims set proposed = proposed || '{"time":"20:00"}';
select is((select read ->> 'time' from public.event_claims), '19:30',
  'and stays as read when the details are fixed');

-- Toran's own job changing an event isn't a correction.
set local role service_role;
update public.events set title = 'Bhajan Sandhya'
  where id = '20000000-0000-0000-0000-000000000001';
reset role;
select is((select count(*)::int from public.event_corrections), 0,
  'Toran following the website isn''t a correction');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
select lives_ok(
  $$select public.edit_event('20000000-0000-0000-0000-000000000001',
    '{"title":"Bhajan Sandhya","summary":"","starts_at":"2027-01-09 19:30+00","ends_at":"2027-01-09 21:00+00","all_day":false}',
    array['2027-01-09 19:30+00']::timestamptz[], '2027-01-01 00:00+00')$$,
  'the committee corrects the website''s event');
select is((select changed from public.event_corrections), array['time'],
  'the time was wrong');
select is((select added from public.event_corrections), array['end'],
  'the end time was missing');
select is((select origin from public.event_corrections), 'website', 'from a website');

update public.events set status = 'removed' where id = '20000000-0000-0000-0000-000000000003';
select is((select outcome from public.event_corrections where event_id = '20000000-0000-0000-0000-000000000003'),
  'removed', 'taking down a poster''s event is noted');

select lives_ok(
  $$select public.edit_event('20000000-0000-0000-0000-000000000002',
    '{"title":"Committee meeting (AGM)","summary":"","starts_at":"2027-01-10 19:00+00","all_day":false}',
    array['2027-01-10 19:00+00']::timestamptz[], '2027-01-01 00:00+00')$$,
  'the committee edits its own event');
select is((select count(*)::int from public.event_corrections
    where event_id = '20000000-0000-0000-0000-000000000002'), 0,
  'which isn''t a correction of Toran');

select is((select count(*)::int from public.event_corrections), 2,
  'the committee sees its mandir''s corrections');
select throws_ok(
  $$insert into public.event_corrections (event_id, mandir_id, origin)
    values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'website')$$,
  '42501', null, 'but can''t write them');

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.event_corrections), 0,
  'a stranger sees none');

select * from finish();
rollback;
