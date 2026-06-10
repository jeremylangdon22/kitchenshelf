-- Deduplicate shop_item rows per (shop_id, item_id) — keep earliest, remove extras
DELETE FROM shop_item
WHERE id IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY shop_id, item_id ORDER BY id) AS rn
    FROM shop_item
  ) ranked
  WHERE rn > 1
);

-- shop_item_status: no row = active, 'purchased' = bought, 'deferred' = skip this trip
CREATE TABLE shop_item_status (
  shop_id    BIGINT NOT NULL REFERENCES shop(id),
  item_id    BIGINT NOT NULL REFERENCES item(id),
  status     TEXT NOT NULL CHECK (status IN ('purchased', 'deferred')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (shop_id, item_id)
);

-- Migrate is_checked → shop_item_status
INSERT INTO shop_item_status (shop_id, item_id, status)
SELECT shop_id, item_id, 'purchased'
FROM shop_item
WHERE is_checked = TRUE AND item_id IS NOT NULL;

-- Add provenance columns
ALTER TABLE shop_item ADD COLUMN recipe_item_id BIGINT REFERENCES recipe_item(id);
ALTER TABLE shop_item ADD COLUMN pantry_item_id BIGINT REFERENCES pantry_item(id);

-- Populate recipe_item_id from stored recipe_id + item_id
UPDATE shop_item si
SET recipe_item_id = (
  SELECT ri.id
  FROM recipe_item ri
  WHERE ri.recipe_id = si.recipe_id
    AND ri.item_id = si.item_id
    AND ri.kind = 'ingredient'
  ORDER BY ri.position
  LIMIT 1
)
WHERE si.source = 'recipe'
  AND si.recipe_id IS NOT NULL
  AND si.item_id IS NOT NULL;

-- Drop orphaned rows (recipe deleted or no matching recipe_item)
DELETE FROM shop_item WHERE recipe_item_id IS NULL AND pantry_item_id IS NULL;

-- Drop old columns before inserting new rows (name is NOT NULL)
ALTER TABLE shop_item
  DROP COLUMN name,
  DROP COLUMN quantity,
  DROP COLUMN unit_id,
  DROP COLUMN note,
  DROP COLUMN is_checked,
  DROP COLUMN source,
  DROP COLUMN recipe_id;

-- Insert rows for recipe_items from active shop_recipes not yet represented
-- (items that were deduplicated when a second recipe was added)
INSERT INTO shop_item (shop_id, item_id, recipe_item_id)
SELECT sr.shop_id, ri.item_id, ri.id
FROM shop_recipe sr
JOIN recipe_item ri ON ri.recipe_id = sr.recipe_id
  AND ri.kind = 'ingredient'
  AND ri.item_id IS NOT NULL
WHERE NOT EXISTS (
  SELECT 1 FROM shop_item si
  WHERE si.shop_id = sr.shop_id
    AND si.recipe_item_id = ri.id
);

-- item_id is always set after removing orphans
ALTER TABLE shop_item ALTER COLUMN item_id SET NOT NULL;

-- Enforce uniqueness on provenance keys
CREATE UNIQUE INDEX shop_item_recipe_item_uidx ON shop_item (shop_id, recipe_item_id) WHERE recipe_item_id IS NOT NULL;
CREATE UNIQUE INDEX shop_item_pantry_item_uidx ON shop_item (shop_id, pantry_item_id) WHERE pantry_item_id IS NOT NULL;
