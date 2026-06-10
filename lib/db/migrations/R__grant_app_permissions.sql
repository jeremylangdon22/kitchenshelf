-- Grant access to application roles on the core schema.
-- Repeatable so it covers tables added in future migrations.
-- Safe to re-run (GRANT is idempotent).

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gourmise_app') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA core TO gourmise_app';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA core TO gourmise_app';
    EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA core TO gourmise_app';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA core GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO gourmise_app';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA core GRANT USAGE, SELECT ON SEQUENCES TO gourmise_app';
    -- waitlist lives in public schema (used by provisionMe + admin to manage approval)
    EXECUTE 'GRANT USAGE ON SCHEMA public TO gourmise_app';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.waitlist TO gourmise_app';
    EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.waitlist_id_seq TO gourmise_app';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gourmise_public') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA core TO gourmise_public';
    EXECUTE 'GRANT SELECT ON ALL TABLES IN SCHEMA core TO gourmise_public';
    EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA core TO gourmise_public';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA core GRANT SELECT ON TABLES TO gourmise_public';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA core GRANT USAGE, SELECT ON SEQUENCES TO gourmise_public';
    -- waitlist INSERT comes from the public www app via PUBLIC_DATABASE_URL (this role)
    EXECUTE 'GRANT USAGE ON SCHEMA public TO gourmise_public';
    EXECUTE 'GRANT INSERT ON public.waitlist TO gourmise_public';
    EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.waitlist_id_seq TO gourmise_public';
  END IF;
END;
$$;
