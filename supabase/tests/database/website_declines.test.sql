-- A committee stopping Toran reading its website is remembered (decision
-- 0045), by that committee only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email) values
  ('20000000-0000-0000-0000-000000000001', 'committee@example.com'),
  ('20000000-0000-0000-0000-000000000002', 'other@example.com');
insert into public.mandirs (id, slug, name, town, region, status) values
  ('10000000-0000-0000-0000-000000000001', 'decline-one', 'Decline One', 'Leeds', 'Yorkshire', 'claimed'),
  ('10000000-0000-0000-0000-000000000002', 'decline-two', 'Decline Two', 'Leeds', 'Yorkshire', 'claimed');
insert into public.mandir_admins (mandir_id, user_id) values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001');

set local role authenticated;
set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-000000000001", "role": "authenticated"}';

select lives_ok(
  $$insert into public.website_declines (mandir_id) values ('10000000-0000-0000-0000-000000000001')$$,
  'a committee stops Toran reading its own website'
);
select throws_ok(
  $$insert into public.website_declines (mandir_id) values ('10000000-0000-0000-0000-000000000002')$$,
  '42501',
  null,
  'but not another mandir''s'
);

set local request.jwt.claims = '{"sub": "20000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is(
  (select count(*)::int from public.website_declines),
  0,
  'nobody else sees it'
);

reset role;
set local role service_role;
select is(
  (select count(*)::int from public.website_declines
    where mandir_id = '10000000-0000-0000-0000-000000000001'),
  1,
  'the night job reads it'
);

select * from finish();
rollback;
