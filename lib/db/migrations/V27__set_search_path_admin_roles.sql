-- Set search_path for admin/superuser roles used by TablePlus and migrations.
-- Each role only exists in certain environments, so we check pg_roles first.
-- Roles we lack permission to alter (e.g. superuser roles on managed Postgres)
-- are silently skipped.
-- gourmise_public is intentionally excluded — it should only see public.
DO $$
DECLARE
  r TEXT;
BEGIN
  FOREACH r IN ARRAY ARRAY['postgres', 'snowflake_admin', 'snowflake_app'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      BEGIN
        EXECUTE 'ALTER ROLE ' || quote_ident(r) || ' SET search_path TO core, public';
      EXCEPTION WHEN insufficient_privilege THEN
        NULL; -- skip roles we don't have permission to alter
      END;
    END IF;
  END LOOP;
END;
$$;
