-- The outreach kit's numbers (decision 0043): each mandir's upcoming events,
-- views, followers and asks, for Toran admins (with the second factor) only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@example.com'),
  ('dddddddd-0000-0000-0000-000000000004', 't@example.com');
insert into public.toran_admins (user_id) values ('dddddddd-0000-0000-0000-000000000004');
insert into public.mandirs (id, slug, name, town, region, status, website) values
  ('10000000-0000-0000-0000-000000000001', 'mandir-one', 'Mandir One', 'Harrow', 'London', 'listed', 'https://one.example/'),
  ('10000000-0000-0000-0000-000000000002', 'mandir-hidden', 'Hidden', 'Harrow', 'London', 'hidden', null);
insert into public.events (mandir_id, title, starts_at, status, origin) values
  ('10000000-0000-0000-0000-000000000001', 'Coming up', now() + interval '3 days', 'published', 'website'),
  ('10000000-0000-0000-0000-000000000001', 'Been and gone', now() - interval '3 days', 'published', 'website'),
  ('10000000-0000-0000-0000-000000000001', 'Typed in', now() + interval '5 days', 'published', 'mandir');
insert into public.daily_counts (day, path, metric, count) values
  (current_date, '/mandirs/mandir-one', 'view', 30),
  (current_date, '/mandirs/mandir-one/events/x', 'view', 12),
  (current_date - 60, '/mandirs/mandir-one', 'view', 99),
  (current_date, '/mandirs/mandir-one', 'follow', 5),
  (current_date, '/mandirs/mandir-one', 'unfollow', 1),
  (current_date, '/mandirs/mandir-one', 'ask', 2);

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
select throws_ok($$select * from public.outreach_numbers(current_date - 30)$$,
  '42501', null, 'not for anyone but Toran''s admins');

select set_config('request.jwt.claims',
  '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
select is(
  (select upcoming || '|' || from_website from public.outreach_numbers(current_date - 30) where slug = 'mandir-one'),
  '2|1', 'its upcoming events, and how many came from its website');
select is(
  (select views from public.outreach_numbers(current_date - 30) where slug = 'mandir-one'),
  42, 'views of its page and its events since the day given');
select is(
  (select followers || '|' || asks from public.outreach_numbers(current_date - 30) where slug = 'mandir-one'),
  '4|2', 'its followers and asks to post');
select is(
  (select count(*)::int from public.outreach_numbers(current_date - 30) where slug = 'mandir-hidden'),
  0, 'not hidden mandirs');
select is(
  (select committee || '|' || linked || '|' || has_times from public.outreach_numbers(current_date - 30) where slug = 'mandir-one'),
  '0|false|false', 'and whether it has a committee, a linked website and times');

select * from finish();
rollback;
