-- Packaging/container modifier for recipe ingredients.
-- Sits between quantity/unit and food item in the display:
-- e.g. count=1, quantity=28, unit=oz, modifier=can, food=Diced Tomatoes
-- → "1 · 28 oz · can · Diced Tomatoes"
-- Free text with common values (can, jar, bottle, bag, box, carton, packet, tin).

ALTER TABLE recipe_ingredient ADD COLUMN modifier TEXT;
