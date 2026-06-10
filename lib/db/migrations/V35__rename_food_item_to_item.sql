-- Rename food_item → item, add kind column, rename related columns and tables.

-- ---------------------------------------------------------------------------
-- 1. Rename table
-- ---------------------------------------------------------------------------
ALTER TABLE food_item RENAME TO item;

-- ---------------------------------------------------------------------------
-- 2. Add kind column
-- ---------------------------------------------------------------------------
ALTER TABLE item
  ADD COLUMN kind VARCHAR NOT NULL DEFAULT 'food'
    CHECK (kind IN ('food', 'supplies', 'household'));

-- ---------------------------------------------------------------------------
-- 3. Rename food_item_id columns in dependent tables
-- ---------------------------------------------------------------------------
ALTER TABLE recipe_ingredient RENAME COLUMN food_item_id TO item_id;
ALTER TABLE unit_conversion    RENAME COLUMN food_item_id TO item_id;
ALTER TABLE chef_food_item     RENAME COLUMN food_item_id TO item_id;
ALTER TABLE pantry_item        RENAME COLUMN food_item_id TO item_id;
ALTER TABLE grocery_item       RENAME COLUMN food_item_id TO item_id;

-- ---------------------------------------------------------------------------
-- 4. Rename chef_food_item → chef_item
-- ---------------------------------------------------------------------------
ALTER TABLE chef_food_item RENAME TO chef_item;

-- ---------------------------------------------------------------------------
-- 5. Rename unique index
-- ---------------------------------------------------------------------------
ALTER INDEX food_item_platform_name_unique RENAME TO item_platform_name_unique;

-- ---------------------------------------------------------------------------
-- 6. Drop old trigger and function, recreate with new names
-- ---------------------------------------------------------------------------
DROP TRIGGER food_item_set_grocery_section ON item;
DROP FUNCTION derive_food_item_grocery_section;

CREATE OR REPLACE FUNCTION derive_item_grocery_section()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.parent_id IS NULL THEN
    NEW.grocery_section := NULL;
  ELSE
    WITH RECURSIVE ancestors AS (
      SELECT id, name, parent_id FROM item WHERE id = NEW.parent_id
      UNION ALL
      SELECT i.id, i.name, i.parent_id FROM item i
        JOIN ancestors a ON i.id = a.parent_id
    )
    SELECT name INTO NEW.grocery_section FROM ancestors WHERE parent_id IS NULL LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER item_set_grocery_section
BEFORE INSERT ON item
FOR EACH ROW EXECUTE FUNCTION derive_item_grocery_section();
