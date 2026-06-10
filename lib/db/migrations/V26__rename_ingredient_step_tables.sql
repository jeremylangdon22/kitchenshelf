ALTER TABLE ingredient RENAME TO recipe_ingredient;
ALTER TABLE step RENAME TO recipe_step;
ALTER TABLE recipe DROP COLUMN IF EXISTS ingredient_count;
