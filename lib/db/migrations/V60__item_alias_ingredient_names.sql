-- Add ingredient display name columns to item_alias, mirroring item.ingredient_singular_name
-- and item.ingredient_plural_name. Used when is_preferred=TRUE or when the alias name
-- needs its own singular/plural form (e.g. "Garbanzo Beans" → singular "Garbanzo Bean").

ALTER TABLE item_alias
  ADD COLUMN ingredient_singular_name TEXT,
  ADD COLUMN ingredient_plural_name   TEXT;
