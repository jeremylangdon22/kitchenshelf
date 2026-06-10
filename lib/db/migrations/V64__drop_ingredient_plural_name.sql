-- ingredient_plural_name is always identical to item.name for countable nouns
-- (item.name is already the plural form by convention). The column adds no value
-- and was inconsistently populated. Use item.name directly for the plural display.

ALTER TABLE item DROP COLUMN IF EXISTS ingredient_plural_name;
