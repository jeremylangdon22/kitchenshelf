-- Rename kind value 'supplies' → 'supply' for consistency (all kind values now singular).

ALTER TABLE item DROP CONSTRAINT item_kind_check;

UPDATE item SET kind = 'supply' WHERE kind = 'supplies';

ALTER TABLE item ADD CONSTRAINT item_kind_check
  CHECK (kind IN ('food', 'supply', 'household'));
