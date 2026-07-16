-- Dedicated database for the RLS test suite (pnpm test:rls) so isolation tests
-- never touch dev data. Same role model as the main database.

CREATE DATABASE campreg_test OWNER campreg_migrator;

\connect campreg_test

GRANT USAGE ON SCHEMA public TO campreg_app;

ALTER DEFAULT PRIVILEGES FOR ROLE campreg_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO campreg_app;
ALTER DEFAULT PRIVILEGES FOR ROLE campreg_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO campreg_app;
