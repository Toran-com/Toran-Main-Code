-- Posting AI reads straight away (decision 0038): each read keeps when
-- Toran posted it, or why it waits; a committee sees both for its own
-- mandir only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'member@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'stranger@example.com');
insert into public.mandirs (id, slug, name, town, region, status) values
  ('10000000-0000-0000-0000-000000000001', 'mandir-one', 'Mandir One', 'Harrow', 'London', 'claimed');
insert into public.mandir_admins (mandir_id, user_id) values
  ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.event_claims (id, mandir_id, proposed, wait_reasons) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   '{"title":"Garba night","date":"2027-10-01","time":"07:30","summary":"","repeat":"none","until":"","from":"email","link":"","read":"machine"}',
   '{evening}');

select is((select auto_published_at from public.event_claims), null,
  'a read waiting has not been posted');
select is((select wait_reasons from public.event_claims), '{evening}'::text[],
  'and keeps why it waits');
select throws_ok(
  $$update public.event_claims set wait_reasons = '{a,b,c,d,e,f,g,h,i,j,k}'$$,
  '23514', null, 'at most ten reasons');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is((select array_to_string(wait_reasons, ',') from public.event_claims), 'evening',
  'the committee sees why it waits');
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.event_claims), 0,
  'others don''t');

select * from finish();
rollback;
