-- Keeping a connected website and the page in step (decision 0033): which
-- Toran event each website event became is the committee's to see, not
-- anyone else's, and only the site's own code writes it. New connections
-- check first until trust is earned.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'member@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'stranger@example.com');
insert into public.mandirs (id, slug, name, town, region, status) values
  ('10000000-0000-0000-0000-000000000001', 'mandir-one', 'Mandir One', 'Harrow', 'London', 'claimed');
insert into public.mandir_admins (mandir_id, user_id) values
  ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.events (id, mandir_id, title, starts_at, status, origin) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'Bhajan Sandhya', now() + interval '7 days', 'published', 'website');
insert into public.website_events (mandir_id, source_key, event_id, fingerprint, applied_at) values
  ('10000000-0000-0000-0000-000000000001', 'ics:bhajan', '20000000-0000-0000-0000-000000000001',
   repeat('a', 64), now());
insert into public.website_connections (mandir_id, website) values
  ('10000000-0000-0000-0000-000000000001', 'https://one.example/');

select is((select auto_publish from public.website_connections), false,
  'a new connection checks first');
select is((select trust_streak from public.website_connections), 0, 'with no trust earned yet');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.website_events), 1,
  'a committee sees which events follow its website');
select throws_ok($$ insert into public.website_events (mandir_id, source_key, event_id, fingerprint, applied_at)
  values ('10000000-0000-0000-0000-000000000001', 'x', '20000000-0000-0000-0000-000000000001', repeat('b', 64), now()) $$,
  '42501', null, 'but can''t write them');

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.website_events), 0, 'a stranger sees none');
reset role;

set local role anon;
select throws_ok($$ select * from public.website_events $$, '42501', null, 'nor do visitors');
reset role;

delete from public.events where id = '20000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.website_events), 0,
  'the link goes when the event does');

select * from finish();
rollback;
