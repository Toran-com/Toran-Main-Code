-- Toran's night jobs use the project's secret key (the service_role, decision
-- 0016). On the live project, tables don't give the service_role anything
-- by themselves, and only the tables made for the jobs granted it (job_runs,
-- website_connections and the like). So the jobs couldn't read mandirs,
-- events or sources there: the daily times job stopped at "permission denied
-- for table mandirs", and the website job, which now links mandirs' websites
-- (decision 0042), would too. A local database grants it everything, which
-- is why the tests didn't see it.
--
-- The service_role is the server's own key and passes row level security by
-- design; it's only ever used on the server (lib/supabase/robot.ts). Give it
-- what Supabase normally gives it, on every table, and on tables made later.

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public
  grant usage, select on sequences to service_role;
