-- Set default search_path for the current role.
-- Means table names can be used unqualified (no core. prefix needed).
-- core first so our tables shadow any public schema names.
-- Note: ALTER DATABASE requires database ownership (not available in managed Postgres);
-- ALTER ROLE requires only being that role, which is always satisfied.
DO $$
BEGIN
  EXECUTE 'ALTER ROLE ' || current_user || ' SET search_path TO core, public';
END;
$$;
