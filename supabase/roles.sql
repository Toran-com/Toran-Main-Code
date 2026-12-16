-- Run before the migrations on a local or CI database (supabase start, db
-- reset). The live project doesn't give the night jobs' key (the
-- service_role) anything by itself: only what migrations grant it. A local
-- database gives it everything, which hid that the night jobs couldn't
-- read tables (20261207100000_robot_grants.sql) or call functions
-- (20261216100000_robot_function_grants.sql) there. Taking those defaults
-- away here makes the tests see what the live project sees (decision 0047).
alter default privileges for role postgres in schema public
  revoke all on tables from service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from service_role;
alter default privileges for role postgres in schema public
  revoke all on functions from service_role;
