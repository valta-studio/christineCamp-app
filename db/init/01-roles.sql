-- Runs once on first postgres container boot (docker-entrypoint-initdb.d).
-- Two-role model (Hard Rule 1):
--   campreg_migrator — container superuser-equivalent owner; runs migrations + seed.
--   campreg_app      — the ONLY role the app/worker connect as; RLS applies to it.
-- Dev-only credentials; production roles are provisioned by the deploy runbook.

CREATE ROLE campreg_app LOGIN PASSWORD 'campreg_app_dev_password'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;

GRANT USAGE ON SCHEMA public TO campreg_app;

ALTER DEFAULT PRIVILEGES FOR ROLE campreg_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO campreg_app;
ALTER DEFAULT PRIVILEGES FOR ROLE campreg_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO campreg_app;
