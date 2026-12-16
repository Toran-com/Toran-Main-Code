-- The night jobs' key (the service_role) can read and write every table,
-- as on the live project after 20261207100000_robot_grants.sql: the daily
-- times job had stopped at "permission denied for table mandirs".
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- And every function, as on the live project after
-- 20261216100000_robot_function_grants.sql: adding an event fires a trigger
-- that calls is_mandir_admin, so without it every night job's event was
-- refused.
select is(
  (select count(*)::int from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and not has_function_privilege('service_role', p.oid, 'EXECUTE')),
  0,
  'the service_role can run every function'
);
select ok(
  has_function_privilege('service_role', 'public.is_mandir_admin(uuid)', 'EXECUTE'),
  'the service_role can run is_mandir_admin (the events trigger calls it)'
);
select ok(
  exists (select 1 from pg_proc where proname = 'edit_event'
    and pronamespace = 'public'::regnamespace
    and has_function_privilege('service_role', oid, 'EXECUTE')),
  'the service_role can change an event (website sync follows changes)'
);
create function public.robot_grants_probe_fn() returns int language sql as $$ select 1 $$;
select ok(
  has_function_privilege('service_role', 'public.robot_grants_probe_fn()', 'EXECUTE'),
  'a function made later is the service_role''s too'
);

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
