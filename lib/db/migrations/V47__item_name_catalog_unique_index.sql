-- Unique index on item(name, catalog_id) for seeded items.
-- Replaces the old (name, parent_id) unique index dropped in V45.
-- Required for the ON CONFLICT clause in R__seed_food_items.sql.

CREATE UNIQUE INDEX IF NOT EXISTS item_name_catalog_unique
  ON item (name, catalog_id) WHERE chef_id IS NULL;
