-- The night jobs' key (the service_role) can read and write every table,
-- as on the live project after 20261207100000_robot_grants.sql: the daily
-- times job had stopped at "permission denied for table mandirs".
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select is(
  (select count(*)::int from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and not has_table_privilege('service_role', c.oid, 'SELECT')),
  0,
  'the service_role can read every table'
);
select ok(
  has_table_privilege('service_role', 'public.mandirs', 'SELECT, UPDATE'),
  'the service_role can read and update mandirs (daily times, website linking)'
);
select ok(
  has_table_privilege('service_role', 'public.events', 'SELECT, INSERT, UPDATE'),
  'the service_role can add and change events (website sync)'
);

create table public.robot_grants_probe (id int);
select ok(
  has_table_privilege('service_role', 'public.robot_grants_probe', 'SELECT, INSERT, UPDATE, DELETE'),
  'a table made later is the service_role''s too'
);

select * from finish();
rollback;
