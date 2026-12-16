-- The night jobs' key (the service_role) may call every function, as a
-- local database lets it. On the live project it couldn't: functions made
-- by migrations are given only to the roles each migration names, and the
-- service_role was never named. So every event the night jobs tried to add
-- or change was refused, because the trigger that stamps who confirmed an
-- event (stamp_event_confirmation) calls is_mandir_admin, and Postgres
-- checks that the caller may run it even when the trigger doesn't need it:
-- "permission denied for function is_mandir_admin". The website job, the
-- review queue's publishing and the AI's auto-posting all published
-- nothing, and the code said nothing (decision 0047).
--
-- 20261207100000_robot_grants.sql gave it the tables; this gives it the
-- functions, now and later. The service_role is the server's own key, passes
-- row level security by design, and is only used on the server
-- (lib/supabase/robot.ts).

grant execute on all functions in schema public to service_role;

alter default privileges in schema public
  grant execute on functions to service_role;
