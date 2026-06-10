-- After V45 (catalog normalization), former subcategory item rows were
-- soft-deleted. Any recipe_ingredient rows that pointed to those nodes
-- (which should never have been valid ingredient targets) need repair:
--   - Where a leaf with the same name now exists, reroute to it.
--   - Where no matching leaf exists (e.g. "Butter", "Bread" are subcategories
--     with no single-item equivalent), null out item_id so the ingredient
--     falls back to its original text name for manual re-linking.

-- Step 1: reroute to matching leaf where one exists
UPDATE recipe_ingredient ri
SET item_id = leaf.id
FROM item deleted_node
JOIN item leaf
  ON leaf.name = deleted_node.name
  AND leaf.deleted_at IS NULL
  AND leaf.catalog_id IS NOT NULL
WHERE ri.item_id = deleted_node.id
  AND deleted_node.deleted_at IS NOT NULL
  AND deleted_node.catalog_id IS NULL;

-- Step 2: null out any remaining dangling references (no matching leaf found)
UPDATE recipe_ingredient ri
SET item_id = NULL
FROM item deleted_node
WHERE ri.item_id = deleted_node.id
  AND deleted_node.deleted_at IS NOT NULL;

-- Same fixup for pantry_item and grocery_item

-- For pantry_item: delete any row where the target leaf already exists
-- (to avoid unique constraint violation), then reroute the rest
DELETE FROM pantry_item pi
USING item deleted_node
JOIN item leaf
  ON leaf.name = deleted_node.name
  AND leaf.deleted_at IS NULL
  AND leaf.catalog_id IS NOT NULL
WHERE pi.item_id = deleted_node.id
  AND deleted_node.deleted_at IS NOT NULL
  AND deleted_node.catalog_id IS NULL
  AND EXISTS (
    SELECT 1 FROM pantry_item pi2
    WHERE pi2.pantry_id = pi.pantry_id AND pi2.item_id = leaf.id
  );

UPDATE pantry_item pi
SET item_id = leaf.id
FROM item deleted_node
JOIN item leaf
  ON leaf.name = deleted_node.name
  AND leaf.deleted_at IS NULL
  AND leaf.catalog_id IS NOT NULL
WHERE pi.item_id = deleted_node.id
  AND deleted_node.deleted_at IS NOT NULL
  AND deleted_node.catalog_id IS NULL;

DELETE FROM pantry_item
WHERE item_id IN (SELECT id FROM item WHERE deleted_at IS NOT NULL);

UPDATE grocery_item gi
SET item_id = leaf.id
FROM item deleted_node
JOIN item leaf
  ON leaf.name = deleted_node.name
  AND leaf.deleted_at IS NULL
  AND leaf.catalog_id IS NOT NULL
WHERE gi.item_id = deleted_node.id
  AND deleted_node.deleted_at IS NOT NULL
  AND deleted_node.catalog_id IS NULL;

UPDATE grocery_item gi
SET item_id = NULL
FROM item deleted_node
WHERE gi.item_id = deleted_node.id
  AND deleted_node.deleted_at IS NOT NULL;
