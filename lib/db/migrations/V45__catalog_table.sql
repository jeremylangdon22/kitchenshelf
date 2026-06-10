-- Normalize the item hierarchy into a dedicated `catalog` table.
--
-- Previously `item` held categories, subcategories, and leaf items in one
-- self-referencing table. This caused bugs where subcategory nodes could be
-- accidentally used as ingredients. Now:
--   catalog(id, name, parent_id)  — 2-level hierarchy: categories + subcategories
--   item.catalog_id → catalog     — every item is a leaf; only leaves are ingredients
--
-- The trigger enforces that item.catalog_id always references a subcategory
-- (parent_id IS NOT NULL in catalog), preventing links to top-level categories.

-- ---------------------------------------------------------------------------
-- 1. Create catalog table
-- ---------------------------------------------------------------------------

CREATE TABLE catalog (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       TEXT    NOT NULL,
  parent_id  BIGINT  REFERENCES catalog(id),
  kind       TEXT    NOT NULL DEFAULT 'food',
  is_seeded  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX catalog_name_parent_unique
  ON catalog (name, COALESCE(parent_id, -1));

-- ---------------------------------------------------------------------------
-- 2. Populate catalog: top-level categories, then subcategories
-- ---------------------------------------------------------------------------

-- Categories: item rows with no parent
INSERT INTO catalog (name, kind, is_seeded, created_at)
SELECT name, kind, is_seeded, created_at
FROM item
WHERE parent_id IS NULL
  AND chef_id IS NULL
  AND deleted_at IS NULL
ORDER BY id;

-- Subcategories: item rows whose parent is a top-level category and which
-- have children of their own (i.e. they are not leaves)
INSERT INTO catalog (name, parent_id, kind, is_seeded, created_at)
SELECT
  sub.name,
  cat.id AS parent_id,
  sub.kind,
  sub.is_seeded,
  sub.created_at
FROM item sub
JOIN item old_cat ON old_cat.id = sub.parent_id
JOIN catalog cat  ON cat.name = old_cat.name AND cat.parent_id IS NULL
WHERE sub.parent_id IS NOT NULL
  AND old_cat.parent_id IS NULL
  AND sub.chef_id IS NULL
  AND sub.deleted_at IS NULL
  AND EXISTS (
    SELECT 1 FROM item leaf
    WHERE leaf.parent_id = sub.id AND leaf.deleted_at IS NULL
  )
ORDER BY sub.id;

-- ---------------------------------------------------------------------------
-- 3. Capture category/subcategory item IDs before we alter the table
-- ---------------------------------------------------------------------------

CREATE TEMP TABLE _old_hierarchy_item_ids AS
SELECT id FROM item
WHERE (
  -- top-level category
  parent_id IS NULL
  -- subcategory (has children)
  OR EXISTS (SELECT 1 FROM item ch WHERE ch.parent_id = item.id AND ch.deleted_at IS NULL)
)
AND chef_id IS NULL
AND deleted_at IS NULL;

-- ---------------------------------------------------------------------------
-- 4. Add catalog_id to item and populate it for leaf items
-- ---------------------------------------------------------------------------

ALTER TABLE item ADD COLUMN catalog_id BIGINT REFERENCES catalog(id);

-- For each leaf item: trace the chain leaf → old_sub → old_cat to find the
-- matching catalog subcategory entry
UPDATE item leaf
SET catalog_id = cat_sub.id
FROM item old_sub
JOIN item old_cat  ON old_cat.id  = old_sub.parent_id
JOIN catalog cat   ON cat.name    = old_cat.name AND cat.parent_id IS NULL
JOIN catalog cat_sub ON cat_sub.name = old_sub.name AND cat_sub.parent_id = cat.id
WHERE leaf.parent_id = old_sub.id
  AND old_sub.parent_id IS NOT NULL
  AND leaf.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM item ch WHERE ch.parent_id = leaf.id AND ch.deleted_at IS NULL
  );

-- ---------------------------------------------------------------------------
-- 5. Trigger: enforce catalog_id references a subcategory
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION enforce_item_catalog_subcategory()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.catalog_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM catalog WHERE id = NEW.catalog_id AND parent_id IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'item.catalog_id must reference a subcategory, not a top-level category';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER item_catalog_must_be_subcategory
  BEFORE INSERT OR UPDATE OF catalog_id ON item
  FOR EACH ROW EXECUTE FUNCTION enforce_item_catalog_subcategory();

-- ---------------------------------------------------------------------------
-- 6. Drop grocery_section trigger, function, and column
-- ---------------------------------------------------------------------------

DROP TRIGGER IF EXISTS item_set_grocery_section ON item;
DROP FUNCTION IF EXISTS derive_item_grocery_section();
ALTER TABLE item DROP COLUMN IF EXISTS grocery_section;

-- ---------------------------------------------------------------------------
-- 7. Drop parent_id and clean up old hierarchy rows from item
-- ---------------------------------------------------------------------------

DROP INDEX IF EXISTS item_name_parent_unique;
ALTER TABLE item DROP COLUMN parent_id;

-- Soft-delete the former category/subcategory item rows (now in catalog)
UPDATE item SET deleted_at = NOW()
WHERE id IN (SELECT id FROM _old_hierarchy_item_ids)
  AND deleted_at IS NULL;

DROP TABLE _old_hierarchy_item_ids;
