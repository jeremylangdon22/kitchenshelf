CREATE OR REPLACE FUNCTION derive_food_item_grocery_section()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.parent_id IS NULL THEN
    NEW.grocery_section := NULL;
  ELSE
    WITH RECURSIVE ancestors AS (
      SELECT id, name, parent_id FROM food_item WHERE id = NEW.parent_id
      UNION ALL
      SELECT f.id, f.name, f.parent_id FROM food_item f
        JOIN ancestors a ON f.id = a.parent_id
    )
    SELECT name INTO NEW.grocery_section FROM ancestors WHERE parent_id IS NULL LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER food_item_set_grocery_section
BEFORE INSERT ON food_item
FOR EACH ROW EXECUTE FUNCTION derive_food_item_grocery_section();
