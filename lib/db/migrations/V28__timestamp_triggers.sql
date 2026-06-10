-- Add missing timestamp columns for consistency
ALTER TABLE post_like   ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE chef_follow ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE platform_config ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Trigger function: auto-set updated_at on every UPDATE
CREATE OR REPLACE FUNCTION core.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Attach trigger to every table in core schema that has an updated_at column
DO $$
DECLARE
  t TEXT;
BEGIN
  FOR t IN
    SELECT c.table_name
    FROM information_schema.columns c
    WHERE c.table_schema = 'core'
      AND c.column_name  = 'updated_at'
  LOOP
    EXECUTE format(
      'CREATE OR REPLACE TRIGGER set_updated_at
       BEFORE UPDATE ON core.%I
       FOR EACH ROW EXECUTE FUNCTION core.set_updated_at()',
      t
    );
  END LOOP;
END;
$$;
