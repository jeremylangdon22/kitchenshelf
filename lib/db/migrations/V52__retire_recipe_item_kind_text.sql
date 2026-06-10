-- Promote all legacy kind='text' recipe_item rows to kind='ingredient'.
-- The 'text' kind was replaced by the 'Other' catchall item in the import pipeline.
-- Rows promoted here have item_id = NULL and will display using their name column
-- until the chef assigns a proper food item.
UPDATE recipe_item SET kind = 'ingredient' WHERE kind = 'text';
