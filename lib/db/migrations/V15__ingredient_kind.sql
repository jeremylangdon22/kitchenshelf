ALTER TABLE ingredient ADD COLUMN kind VARCHAR NOT NULL DEFAULT 'ingredient'
  CHECK (kind IN ('ingredient', 'text', 'section'));

UPDATE ingredient SET kind = 'section', name = COALESCE(divider_label, '') WHERE is_divider = TRUE;

ALTER TABLE ingredient DROP COLUMN is_divider;
ALTER TABLE ingredient DROP COLUMN divider_label;
