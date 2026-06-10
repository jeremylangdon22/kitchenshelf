-- Remove manual items before restructuring
DELETE FROM grocery_item WHERE source = 'manual';

-- grocery → shop
ALTER TABLE grocery RENAME TO shop;

-- grocery_item → shop_item
ALTER TABLE grocery_item RENAME TO shop_item;
ALTER TABLE shop_item RENAME COLUMN grocery_id TO shop_id;

-- grocery_recipe → shop_recipe
ALTER TABLE grocery_recipe RENAME TO shop_recipe;
ALTER TABLE shop_recipe RENAME COLUMN grocery_id TO shop_id;
