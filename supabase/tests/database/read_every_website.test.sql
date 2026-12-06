-- Toran reads every listed mandir's website (decision 0042): the nightly
-- website job's list has the websites of mandirs with no committee too,
-- and says which ones Toran linked; never a hidden mandir's.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into public.mandirs (id, slug, name, town, region, status) values
  ('10000000-0000-0000-0000-000000000001', 'listed-one', 'Listed One', 'Leeds', 'Yorkshire', 'listed'),
  ('10000000-0000-0000-0000-000000000002', 'claimed-one', 'Claimed One', 'Leeds', 'Yorkshire', 'claimed'),
  ('10000000-0000-0000-0000-000000000003', 'hidden-one', 'Hidden One', 'Leeds', 'Yorkshire', 'hidden');
insert into public.website_connections (mandir_id, website, linked_by_toran) values
  ('10000000-0000-0000-0000-000000000001', 'https://listed.example/', true),
  ('10000000-0000-0000-0000-000000000002', 'https://claimed.example/', false),
  ('10000000-0000-0000-0000-000000000003', 'https://hidden.example/', true);

set local role service_role;
select is(
  (select count(*)::int from jsonb_array_elements(public.website_connections_due(1000)) d
    where d ->> 'slug' in ('listed-one', 'claimed-one')),
  2, 'a listed mandir''s website is read, as a claimed one''s is');
select is(
  (select (d ->> 'linked_by_toran')::boolean from jsonb_array_elements(public.website_connections_due(1000)) d
    where d ->> 'slug' = 'listed-one'),
  true, 'and the job knows Toran linked it');
select is(
  (select count(*)::int from jsonb_array_elements(public.website_connections_due(1000)) d
    where d ->> 'slug' = 'hidden-one'),
  0, 'never a hidden mandir''s');
reset role;

select is(
  (select linked_by_toran from public.website_connections
    where mandir_id = '10000000-0000-0000-0000-000000000002'),
  false, 'a committee''s own link isn''t Toran''s');

select * from finish();
rollback;
