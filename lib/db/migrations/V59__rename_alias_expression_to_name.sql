-- Rename expression → name on item_alias and item_part for clarity.
-- Functional indexes on lower(expression) must be dropped and recreated.

ALTER TABLE item_alias RENAME COLUMN expression TO name;
ALTER TABLE item_part  RENAME COLUMN expression TO name;

DROP INDEX item_alias_expression_idx;
DROP INDEX item_alias_expression_item;
DROP INDEX item_part_expression_item;
DROP INDEX item_part_expression_idx;

CREATE INDEX        item_alias_name_idx  ON item_alias (lower(name));
CREATE UNIQUE INDEX item_alias_name_item ON item_alias (item_id, lower(name));
CREATE UNIQUE INDEX item_part_name_item  ON item_part  (item_id, lower(name));
CREATE INDEX        item_part_name_idx   ON item_part  (lower(name));
