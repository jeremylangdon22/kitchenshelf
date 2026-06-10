-- Remove aliases pointing to items without a catalog (orphan items)
-- before adding the unique constraint.
DELETE FROM item_alias WHERE item_id IN (
  SELECT id FROM item WHERE catalog_id IS NULL AND chef_id IS NULL
);

-- Unique constraint: one row per (item, expression) pair.
-- ON CONFLICT DO NOTHING in R__seed_item_aliases relies on this.
CREATE UNIQUE INDEX item_alias_expression_item ON item_alias (item_id, lower(expression));
