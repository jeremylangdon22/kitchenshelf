ALTER TABLE grocery_item ADD COLUMN recipe_id BIGINT REFERENCES recipe(id);
