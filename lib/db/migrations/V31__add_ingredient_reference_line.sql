-- Stores the raw source line from the reference that produced this ingredient row.
-- Populated on import; null for manually-entered ingredients.

ALTER TABLE recipe_ingredient ADD COLUMN reference_line TEXT;
