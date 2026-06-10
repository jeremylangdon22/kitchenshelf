-- Remove legacy food items that had "Canned" baked into the name.
-- The repeatable seed migration now inserts them without the prefix
-- (e.g. "Canned Black Beans" → "Black Beans" under Canned & Jarred).
-- "Canned Tuna" and "Canned Salmon" under Fish are also removed —
-- they were mis-categorised; canned fish belongs in Canned & Jarred.

-- Clear all referencing rows first to avoid FK violations
UPDATE recipe_ingredient
SET food_item_id = NULL
WHERE food_item_id IN (
  SELECT id FROM food_item
  WHERE chef_id IS NULL
    AND name IN (
      'Canned Whole Tomatoes',
      'Canned Chickpeas', 'Canned Black Beans', 'Canned Kidney Beans',
      'Canned Cannellini Beans', 'Canned Pinto Beans', 'Canned Lentils',
      'Canned Corn', 'Canned Coconut Milk',
      'Canned Tuna', 'Canned Salmon', 'Canned Sardines'
    )
);

DELETE FROM chef_food_item
WHERE food_item_id IN (
  SELECT id FROM food_item
  WHERE chef_id IS NULL
    AND name IN (
      'Canned Whole Tomatoes',
      'Canned Chickpeas', 'Canned Black Beans', 'Canned Kidney Beans',
      'Canned Cannellini Beans', 'Canned Pinto Beans', 'Canned Lentils',
      'Canned Corn', 'Canned Coconut Milk',
      'Canned Tuna', 'Canned Salmon', 'Canned Sardines'
    )
);

DELETE FROM food_item
WHERE chef_id IS NULL
  AND name IN (
    'Canned Whole Tomatoes',
    'Canned Chickpeas', 'Canned Black Beans', 'Canned Kidney Beans',
    'Canned Cannellini Beans', 'Canned Pinto Beans', 'Canned Lentils',
    'Canned Corn', 'Canned Coconut Milk',
    'Canned Tuna', 'Canned Salmon', 'Canned Sardines'
  );
