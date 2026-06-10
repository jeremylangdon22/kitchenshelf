-- Repeatable migration: platform catalog hierarchy and food items
-- Requires V45 (catalog table), V46 (ingredient ref fixup)
-- Safe to re-run — all inserts use ON CONFLICT DO UPDATE SET seeded_at = NOW()
-- 2026-04-30: force re-run after grocery_item/grocery renamed to shop_item/shop (V49)
--
-- Structure:
--   catalog rows: top-level categories (parent_id IS NULL) and subcategories (parent_id IS NOT NULL)
--   item rows:    leaf items only, each with catalog_id pointing to a subcategory

-- ===========================================================================
-- CATALOG — top-level categories
-- ===========================================================================

INSERT INTO catalog (name, kind, is_seeded) VALUES
  ('Produce',         'food',      TRUE),
  ('Dairy & Eggs',    'food',      TRUE),
  ('Meat & Seafood',  'food',      TRUE),
  ('Dry Goods',       'food',      TRUE),
  ('Bakery',          'food',      TRUE),
  ('Baking & Spices', 'food',      TRUE),
  ('Frozen',          'food',      TRUE),
  ('Beverages',       'food',      TRUE),
  ('Supplies',        'supply',    TRUE),
  ('Household',       'household', TRUE)
ON CONFLICT (name, COALESCE(parent_id, -1))
DO UPDATE SET is_seeded = TRUE;

-- ===========================================================================
-- CATALOG — subcategories
-- ===========================================================================

-- Produce
INSERT INTO catalog (name, parent_id, kind, is_seeded)
SELECT v.name, c.id, 'food', TRUE
FROM (VALUES ('Vegetables'), ('Fruits'), ('Fresh Herbs')) AS v(name)
CROSS JOIN (SELECT id FROM catalog WHERE name = 'Produce' AND parent_id IS NULL) c
ON CONFLICT (name, COALESCE(parent_id, -1)) DO UPDATE SET is_seeded = TRUE;

-- Dairy & Eggs
INSERT INTO catalog (name, parent_id, kind, is_seeded)
SELECT v.name, c.id, 'food', TRUE
FROM (VALUES ('Eggs'), ('Milk & Cream'), ('Butter'), ('Cheese'), ('Yogurt')) AS v(name)
CROSS JOIN (SELECT id FROM catalog WHERE name = 'Dairy & Eggs' AND parent_id IS NULL) c
ON CONFLICT (name, COALESCE(parent_id, -1)) DO UPDATE SET is_seeded = TRUE;

-- Meat & Seafood
INSERT INTO catalog (name, parent_id, kind, is_seeded)
SELECT v.name, c.id, 'food', TRUE
FROM (VALUES ('Beef'), ('Pork'), ('Poultry'), ('Lamb'), ('Fish'), ('Shellfish')) AS v(name)
CROSS JOIN (SELECT id FROM catalog WHERE name = 'Meat & Seafood' AND parent_id IS NULL) c
ON CONFLICT (name, COALESCE(parent_id, -1)) DO UPDATE SET is_seeded = TRUE;

-- Dry Goods
INSERT INTO catalog (name, parent_id, kind, is_seeded)
SELECT v.name, c.id, 'food', TRUE
FROM (VALUES
  ('Grains & Pasta'), ('Canned & Jarred'), ('Oils'), ('Vinegars'),
  ('Condiments & Sauces'), ('Nuts & Seeds'), ('Dried Legumes')
) AS v(name)
CROSS JOIN (SELECT id FROM catalog WHERE name = 'Dry Goods' AND parent_id IS NULL) c
ON CONFLICT (name, COALESCE(parent_id, -1)) DO UPDATE SET is_seeded = TRUE;

-- Bakery
INSERT INTO catalog (name, parent_id, kind, is_seeded)
SELECT v.name, c.id, 'food', TRUE
FROM (VALUES ('Bread'), ('Pastry')) AS v(name)
CROSS JOIN (SELECT id FROM catalog WHERE name = 'Bakery' AND parent_id IS NULL) c
ON CONFLICT (name, COALESCE(parent_id, -1)) DO UPDATE SET is_seeded = TRUE;

-- Baking & Spices
INSERT INTO catalog (name, parent_id, kind, is_seeded)
SELECT v.name, c.id, 'food', TRUE
FROM (VALUES ('Baking'), ('Dried Herbs & Spices')) AS v(name)
CROSS JOIN (SELECT id FROM catalog WHERE name = 'Baking & Spices' AND parent_id IS NULL) c
ON CONFLICT (name, COALESCE(parent_id, -1)) DO UPDATE SET is_seeded = TRUE;

-- Frozen
INSERT INTO catalog (name, parent_id, kind, is_seeded)
SELECT v.name, c.id, 'food', TRUE
FROM (VALUES ('Vegetables'), ('Fruit'), ('Seafood')) AS v(name)
CROSS JOIN (SELECT id FROM catalog WHERE name = 'Frozen' AND parent_id IS NULL) c
ON CONFLICT (name, COALESCE(parent_id, -1)) DO UPDATE SET is_seeded = TRUE;

-- Beverages
INSERT INTO catalog (name, parent_id, kind, is_seeded)
SELECT v.name, c.id, 'food', TRUE
FROM (VALUES ('Wine'), ('Spirits & Mixers'), ('Beer'), ('Juices & Drinks'), ('Tea & Coffee')) AS v(name)
CROSS JOIN (SELECT id FROM catalog WHERE name = 'Beverages' AND parent_id IS NULL) c
ON CONFLICT (name, COALESCE(parent_id, -1)) DO UPDATE SET is_seeded = TRUE;

-- Supplies
INSERT INTO catalog (name, parent_id, kind, is_seeded)
SELECT v.name, c.id, 'supply', TRUE
FROM (VALUES ('Paper & Foil'), ('Kitchen Extras')) AS v(name)
CROSS JOIN (SELECT id FROM catalog WHERE name = 'Supplies' AND parent_id IS NULL) c
ON CONFLICT (name, COALESCE(parent_id, -1)) DO UPDATE SET is_seeded = TRUE;

-- Household
INSERT INTO catalog (name, parent_id, kind, is_seeded)
SELECT v.name, c.id, 'household', TRUE
FROM (VALUES ('Paper & Plastic'), ('Cleaning'), ('Personal Care')) AS v(name)
CROSS JOIN (SELECT id FROM catalog WHERE name = 'Household' AND parent_id IS NULL) c
ON CONFLICT (name, COALESCE(parent_id, -1)) DO UPDATE SET is_seeded = TRUE;


-- ===========================================================================
-- ITEMS — helper: lookup catalog subcategory id
-- Usage: (SELECT id FROM catalog WHERE name = '<sub>' AND parent_id = (SELECT id FROM catalog WHERE name = '<cat>' AND parent_id IS NULL))
-- Defined as a macro pattern throughout; no function needed.
-- ===========================================================================

-- ===========================================================================
-- PRODUCE — Vegetables
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Spinach'), ('Kale'), ('Arugula'), ('Romaine Lettuce'), ('Mixed Greens'), ('Cabbage'),
  ('Bok Choy'), ('Collard Greens'), ('Swiss Chard'),
  ('Carrots'), ('Potatoes'), ('Sweet Potatoes'), ('Beets'), ('Turnips'), ('Parsnips'), ('Radishes'),
  ('Onions'), ('Yellow Onions'), ('Red Onions'), ('White Onions'), ('Shallots'), ('Garlic'), ('Leeks'), ('Green Onions'),
  ('Broccoli'), ('Cauliflower'), ('Brussels Sprouts'),
  ('Tomatoes'), ('Cherry Tomatoes'), ('Roma Tomatoes'), ('Heirloom Tomatoes'),
  ('Bell Peppers'), ('Jalapeños'), ('Serrano Peppers'), ('Poblano Peppers'), ('Habaneros'), ('Eggplants'),
  ('Zucchini'), ('Yellow Squash'), ('Butternut Squash'), ('Acorn Squash'), ('Spaghetti Squash'), ('Pumpkins'),
  ('Green Beans'), ('Snap Peas'), ('Edamame'), ('Peas'),
  ('Cremini Mushrooms'), ('Shiitake Mushrooms'), ('Portobello Mushrooms'), ('White Button Mushrooms'),
  ('Oyster Mushrooms'), ('Porcini Mushrooms'),
  ('Corn'), ('Artichokes'), ('Asparagus'), ('Celery'), ('Cucumbers'), ('Fennel'),
  ('Broccoli Rabe'), ('Watercress'), ('Endive'), ('Radicchio'), ('Napa Cabbage'),
  ('Delicata Squash'), ('Kohlrabi'), ('Jicama'), ('Celeriac')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Vegetables' AND top.name = 'Produce'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

UPDATE item SET ingredient_singular_name = 'Potato' WHERE name = 'Potatoes'          AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Sweet Potato' WHERE name = 'Sweet Potatoes'    AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Tomato' WHERE name = 'Tomatoes'          AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Cherry Tomato' WHERE name = 'Cherry Tomatoes'   AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Roma Tomato' WHERE name = 'Roma Tomatoes'     AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Heirloom Tomato' WHERE name = 'Heirloom Tomatoes' AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Radish' WHERE name = 'Radishes'          AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Carrot'              WHERE name = 'Carrots'              AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Beet'                WHERE name = 'Beets'                AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Turnip'              WHERE name = 'Turnips'              AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Parsnip'             WHERE name = 'Parsnips'             AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Onion'               WHERE name = 'Onions'               AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Yellow Onion'        WHERE name = 'Yellow Onions'        AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Red Onion'           WHERE name = 'Red Onions'           AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'White Onion'         WHERE name = 'White Onions'         AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Shallot'             WHERE name = 'Shallots'             AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Leek'                WHERE name = 'Leeks'                AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Green Onion'         WHERE name = 'Green Onions'         AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Brussels Sprout'     WHERE name = 'Brussels Sprouts'     AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Bell Pepper'         WHERE name = 'Bell Peppers'         AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Jalapeño'            WHERE name = 'Jalapeños'            AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Serrano Pepper'      WHERE name = 'Serrano Peppers'      AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Poblano Pepper'      WHERE name = 'Poblano Peppers'      AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Habanero'            WHERE name = 'Habaneros'            AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Eggplant'            WHERE name = 'Eggplants'            AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Pumpkin'             WHERE name = 'Pumpkins'             AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Green Bean'          WHERE name = 'Green Beans'          AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Snap Pea'            WHERE name = 'Snap Peas'            AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Cremini Mushroom'    WHERE name = 'Cremini Mushrooms'    AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Shiitake Mushroom'   WHERE name = 'Shiitake Mushrooms'   AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Portobello Mushroom' WHERE name = 'Portobello Mushrooms' AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'White Button Mushroom' WHERE name = 'White Button Mushrooms' AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Oyster Mushroom'     WHERE name = 'Oyster Mushrooms'     AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Porcini Mushroom'    WHERE name = 'Porcini Mushrooms'    AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Artichoke'           WHERE name = 'Artichokes'           AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Cucumber'            WHERE name = 'Cucumbers'            AND chef_id IS NULL;

-- ===========================================================================
-- PRODUCE — Fruits
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Lemons'), ('Limes'), ('Oranges'), ('Grapefruits'), ('Blood Oranges'), ('Clementines'), ('Meyer Lemons'),
  ('Strawberries'), ('Blueberries'), ('Raspberries'), ('Blackberries'), ('Cranberries'),
  ('Peaches'), ('Nectarines'), ('Plums'), ('Cherries'), ('Apricots'),
  ('Apples'), ('Pears'), ('Quinces'),
  ('Bananas'), ('Mangoes'), ('Pineapples'), ('Papayas'), ('Avocados'), ('Coconuts'),
  ('Watermelons'), ('Cantaloupes'), ('Honeydews'),
  ('Grapes'), ('Figs'), ('Pomegranates'), ('Passion Fruits'), ('Guavas'), ('Lychees'),
  ('Dates'), ('Raisins'), ('Dried Cranberries'), ('Dried Apricots'), ('Prunes'),
  ('Plantains'), ('Dragon Fruits'), ('Kiwis')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Fruits' AND top.name = 'Produce'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

UPDATE item SET ingredient_singular_name = 'Lemon' WHERE name = 'Lemons'                   AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Lime' WHERE name = 'Limes'                     AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Orange' WHERE name = 'Oranges'                 AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Grapefruit' WHERE name = 'Grapefruits'         AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Blood Orange' WHERE name = 'Blood Oranges'     AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Clementine' WHERE name = 'Clementines'         AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Meyer Lemon' WHERE name = 'Meyer Lemons'       AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Strawberry' WHERE name = 'Strawberries'        AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Blueberry' WHERE name = 'Blueberries'          AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Raspberry' WHERE name = 'Raspberries'          AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Blackberry' WHERE name = 'Blackberries'        AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Cranberry' WHERE name = 'Cranberries'          AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Peach' WHERE name = 'Peaches'                  AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Cherry' WHERE name = 'Cherries'                AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Mango' WHERE name = 'Mangoes'                  AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Dried Cranberry' WHERE name = 'Dried Cranberries'  AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Nectarine'    WHERE name = 'Nectarines'    AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Plum'         WHERE name = 'Plums'         AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Apricot'      WHERE name = 'Apricots'      AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Apple'        WHERE name = 'Apples'        AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Pear'         WHERE name = 'Pears'         AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Quince'       WHERE name = 'Quinces'       AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Banana'       WHERE name = 'Bananas'       AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Pineapple'    WHERE name = 'Pineapples'    AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Papaya'       WHERE name = 'Papayas'       AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Avocado'      WHERE name = 'Avocados'      AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Coconut'      WHERE name = 'Coconuts'      AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Watermelon'   WHERE name = 'Watermelons'   AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Cantaloupe'   WHERE name = 'Cantaloupes'   AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Honeydew'     WHERE name = 'Honeydews'     AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Grape'        WHERE name = 'Grapes'        AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Fig'          WHERE name = 'Figs'          AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Pomegranate'  WHERE name = 'Pomegranates'  AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Passion Fruit' WHERE name = 'Passion Fruits' AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Guava'        WHERE name = 'Guavas'        AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Lychee'       WHERE name = 'Lychees'       AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Date'         WHERE name = 'Dates'         AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Raisin'       WHERE name = 'Raisins'       AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Dried Apricot' WHERE name = 'Dried Apricots' AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Prune'        WHERE name = 'Prunes'        AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Plantain'     WHERE name = 'Plantains'     AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Dragon Fruit' WHERE name = 'Dragon Fruits' AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Kiwi'         WHERE name = 'Kiwis'         AND chef_id IS NULL;

-- ===========================================================================
-- PRODUCE — Fresh Herbs
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Basil'), ('Parsley'), ('Flat Leaf Parsley'), ('Cilantro'), ('Mint'), ('Spearmint'),
  ('Rosemary'), ('Thyme'), ('Oregano'), ('Sage'), ('Dill'), ('Tarragon'),
  ('Chives'), ('Bay Leaves'), ('Lemongrass'), ('Kaffir Lime Leaves'),
  ('Epazote'), ('Shiso'), ('Makrut Lime Leaves')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Fresh Herbs' AND top.name = 'Produce'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

UPDATE item SET ingredient_singular_name = 'Bay Leaf' WHERE name = 'Bay Leaves'         AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Makrut Lime Leaf' WHERE name = 'Makrut Lime Leaves' AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Kaffir Lime Leaf' WHERE name = 'Kaffir Lime Leaves' AND chef_id IS NULL;


-- ===========================================================================
-- DAIRY & EGGS — Eggs
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES ('Eggs'), ('Quail Eggs')) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Eggs' AND top.name = 'Dairy & Eggs'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

UPDATE item SET ingredient_singular_name = 'Egg'       WHERE name = 'Eggs'       AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Quail Egg' WHERE name = 'Quail Eggs' AND chef_id IS NULL;

-- ===========================================================================
-- DAIRY & EGGS — Milk & Cream
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Whole Milk'), ('2% Milk'), ('Skim Milk'), ('Heavy Cream'), ('Heavy Whipping Cream'),
  ('Half and Half'), ('Buttermilk'), ('Evaporated Milk'), ('Sweetened Condensed Milk'),
  ('Sour Cream'), ('Crème Fraîche'), ('Oat Milk'), ('Almond Milk'), ('Coconut Milk Beverage')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Milk & Cream' AND top.name = 'Dairy & Eggs'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- DAIRY & EGGS — Butter
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES ('Butter'), ('Unsalted Butter'), ('Salted Butter'), ('Ghee')) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Butter' AND top.name = 'Dairy & Eggs'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- DAIRY & EGGS — Cheese
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Cheddar'), ('Sharp Cheddar'), ('Parmesan'), ('Parmigiano Reggiano'), ('Pecorino Romano'),
  ('Mozzarella'), ('Fresh Mozzarella'), ('Burrata'), ('Ricotta'), ('Cream Cheese'),
  ('Feta'), ('Goat Cheese'), ('Gruyère'), ('Swiss'), ('Emmental'), ('Brie'), ('Camembert'),
  ('Gouda'), ('Aged Gouda'), ('Blue Cheese'), ('Gorgonzola'), ('Roquefort'),
  ('Monterey Jack'), ('Pepper Jack'), ('Fontina'), ('Provolone'), ('Asiago'),
  ('Manchego'), ('Havarti'), ('Colby'), ('Cottage Cheese'), ('Mascarpone'),
  ('Queso Fresco'), ('Queso Blanco'), ('Paneer'), ('Halloumi'),
  ('Taleggio'), ('Comté'), ('Époisses')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Cheese' AND top.name = 'Dairy & Eggs'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- DAIRY & EGGS — Yogurt
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES ('Greek Yogurt'), ('Plain Yogurt'), ('Labneh'), ('Skyr')) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Yogurt' AND top.name = 'Dairy & Eggs'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();


-- ===========================================================================
-- MEAT & SEAFOOD — Beef
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Ground Beef'), ('Beef Chuck'), ('Beef Tenderloin'), ('Ribeye Steak'), ('Sirloin Steak'),
  ('Flank Steak'), ('Skirt Steak'), ('Hanger Steak'), ('New York Strip'), ('Brisket'),
  ('Short Ribs'), ('Beef Stew Meat'), ('Tri Tip'), ('Oxtail'), ('Beef Shank')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Beef' AND top.name = 'Meat & Seafood'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- MEAT & SEAFOOD — Pork
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Ground Pork'), ('Pork Tenderloin'), ('Pork Shoulder'), ('Pork Belly'), ('Pork Chops'),
  ('Pork Ribs'), ('Baby Back Ribs'), ('Spare Ribs'),
  ('Bacon'), ('Pancetta'), ('Prosciutto'), ('Ham'), ('Guanciale'), ('Speck'), ('Mortadella'),
  ('Italian Sausage'), ('Chorizo'), ('Andouille'), ('Salami'), ('Pepperoni'), ('Kielbasa')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Pork' AND top.name = 'Meat & Seafood'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

UPDATE item SET ingredient_singular_name = 'Pork Chop' WHERE name = 'Pork Chops' AND chef_id IS NULL;

-- ===========================================================================
-- MEAT & SEAFOOD — Poultry
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Chicken Breasts'), ('Chicken Thighs'), ('Chicken Legs'), ('Chicken Wings'), ('Whole Chicken'),
  ('Ground Chicken'), ('Turkey Breasts'), ('Ground Turkey'), ('Whole Turkey'),
  ('Duck Breasts'), ('Duck Legs'), ('Whole Duck'), ('Cornish Hen'), ('Quail')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Poultry' AND top.name = 'Meat & Seafood'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

UPDATE item SET ingredient_singular_name = 'Chicken Breast' WHERE name = 'Chicken Breasts' AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Chicken Thigh'  WHERE name = 'Chicken Thighs'  AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Chicken Leg'    WHERE name = 'Chicken Legs'     AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Chicken Wing'   WHERE name = 'Chicken Wings'    AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Turkey Breast'  WHERE name = 'Turkey Breasts'   AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Duck Breast'    WHERE name = 'Duck Breasts'     AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Duck Leg'       WHERE name = 'Duck Legs'        AND chef_id IS NULL;

-- ===========================================================================
-- MEAT & SEAFOOD — Lamb
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Ground Lamb'), ('Lamb Chops'), ('Lamb Shoulder'), ('Leg of Lamb'),
  ('Rack of Lamb'), ('Lamb Shank'), ('Lamb Ribs')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Lamb' AND top.name = 'Meat & Seafood'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

UPDATE item SET ingredient_singular_name = 'Lamb Chop' WHERE name = 'Lamb Chops' AND chef_id IS NULL;

-- ===========================================================================
-- MEAT & SEAFOOD — Fish
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Salmon'), ('Tuna'), ('Cod'), ('Halibut'), ('Tilapia'), ('Sea Bass'), ('Mahi Mahi'),
  ('Trout'), ('Sardines'), ('Anchovies'), ('Swordfish'), ('Snapper'), ('Flounder'), ('Sole'),
  ('Mackerel'), ('Herring'), ('Branzino'), ('Striped Bass'), ('Arctic Char'), ('Catfish'),
  ('Pollock'), ('Monkfish'), ('John Dory')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Fish' AND top.name = 'Meat & Seafood'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

UPDATE item SET ingredient_singular_name = 'Anchovy' WHERE name = 'Anchovies' AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Sardine' WHERE name = 'Sardines'  AND chef_id IS NULL;

-- ===========================================================================
-- MEAT & SEAFOOD — Shellfish
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Shrimp'), ('Scallops'), ('Crab'), ('King Crab Legs'), ('Dungeness Crab'), ('Lobster'),
  ('Clams'), ('Mussels'), ('Oysters'), ('Squid'), ('Octopus'), ('Crayfish'), ('Abalone')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Shellfish' AND top.name = 'Meat & Seafood'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

UPDATE item SET ingredient_singular_name = 'Scallop' WHERE name = 'Scallops' AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Clam'    WHERE name = 'Clams'    AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Mussel'  WHERE name = 'Mussels'  AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Oyster'  WHERE name = 'Oysters'  AND chef_id IS NULL;


-- ===========================================================================
-- DRY GOODS — Grains & Pasta
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Rice'), ('White Rice'), ('Brown Rice'), ('Medium Grain Rice'), ('Short Grain Rice'), ('Long Grain Rice'),
  ('Arborio Rice'), ('Jasmine Rice'), ('Basmati Rice'),
  ('Wild Rice'), ('Black Rice'), ('Red Rice'),
  ('Spaghetti'), ('Penne'), ('Rigatoni'), ('Fettuccine'), ('Linguine'), ('Farfalle'),
  ('Orzo'), ('Lasagna Sheets'), ('Egg Noodles'), ('Tagliatelle'), ('Bucatini'),
  ('Orecchiette'), ('Cavatappi'), ('Ditalini'), ('Pappardelle'), ('Gemelli'),
  ('Udon Noodles'), ('Soba Noodles'), ('Rice Noodles'), ('Glass Noodles'),
  ('Quinoa'), ('Farro'), ('Barley'), ('Bulgur'), ('Rolled Oats'), ('Steel Cut Oats'),
  ('Quick Oats'), ('Cornmeal'), ('Polenta'), ('Couscous'), ('Israeli Couscous'),
  ('Bread Crumbs'), ('Panko'), ('Grits'), ('Millet'), ('Amaranth'), ('Spelt')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Grains & Pasta' AND top.name = 'Dry Goods'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- DRY GOODS — Canned & Jarred
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Whole Tomatoes'), ('Crushed Tomatoes'), ('Diced Tomatoes'),
  ('Whole San Marzano Tomatoes'), ('Crushed San Marzano Tomatoes'), ('Diced San Marzano Tomatoes'),
  ('Tomato Paste'), ('Tomato Sauce'), ('Tomato Purée'),
  ('Chickpeas'), ('Black Beans'), ('Kidney Beans'),
  ('Cannellini Beans'), ('Pinto Beans'), ('Lentils'),
  ('Corn'), ('Coconut Milk'), ('Coconut Cream'),
  ('Tuna'), ('Salmon'), ('Sardines'), ('Anchovies in Oil'),
  ('Chicken Stock'), ('Beef Stock'), ('Vegetable Stock'),
  ('Olives'), ('Kalamata Olives'), ('Capers'), ('Roasted Red Peppers'),
  ('Artichoke Hearts'), ('Sun Dried Tomatoes'), ('Chipotle in Adobo'),
  ('Diced Green Chiles'), ('Fire Roasted Tomatoes'), ('Pumpkin Purée'),
  ('Jackfruit'), ('Hearts of Palm')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Canned & Jarred' AND top.name = 'Dry Goods'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

UPDATE item SET ingredient_singular_name = 'Chickpea'        WHERE name = 'Chickpeas'        AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Olive'           WHERE name = 'Olives'           AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Kalamata Olive'  WHERE name = 'Kalamata Olives'  AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Sun Dried Tomato' WHERE name = 'Sun Dried Tomatoes' AND chef_id IS NULL;

-- ===========================================================================
-- DRY GOODS — Oils
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Olive Oil'), ('Extra Virgin Olive Oil'), ('Vegetable Oil'), ('Canola Oil'),
  ('Coconut Oil'), ('Sesame Oil'), ('Toasted Sesame Oil'), ('Avocado Oil'),
  ('Grapeseed Oil'), ('Peanut Oil'), ('Walnut Oil'), ('Truffle Oil'), ('Chili Oil')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Oils' AND top.name = 'Dry Goods'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- DRY GOODS — Vinegars
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('White Wine Vinegar'), ('Red Wine Vinegar'), ('Balsamic Vinegar'),
  ('Aged Balsamic Vinegar'), ('Apple Cider Vinegar'), ('Rice Vinegar'),
  ('Sherry Vinegar'), ('Champagne Vinegar'), ('White Vinegar'), ('Malt Vinegar')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Vinegars' AND top.name = 'Dry Goods'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- DRY GOODS — Condiments & Sauces
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Soy Sauce'), ('Tamari'), ('Coconut Aminos'), ('Fish Sauce'), ('Oyster Sauce'),
  ('Hoisin Sauce'), ('Worcestershire Sauce'), ('Teriyaki Sauce'), ('Ponzu'),
  ('Hot Sauce'), ('Sriracha'), ('Sambal Oelek'), ('Gochujang'), ('Harissa'),
  ('Ketchup'), ('Dijon Mustard'), ('Whole Grain Mustard'), ('Yellow Mustard'),
  ('Mayonnaise'), ('Tahini'), ('White Miso'), ('Red Miso'), ('Yellow Miso'),
  ('XO Sauce'), ('Doubanjiang'), ('Black Bean Paste'), ('Chili Garlic Sauce'),
  ('Liquid Smoke'), ('Pickle Juice'), ('Truffle Paste')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Condiments & Sauces' AND top.name = 'Dry Goods'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- DRY GOODS — Nuts & Seeds
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Almonds'), ('Sliced Almonds'), ('Walnuts'), ('Pecans'), ('Cashews'), ('Pistachios'),
  ('Pine Nuts'), ('Hazelnuts'), ('Peanuts'), ('Macadamia Nuts'), ('Brazil Nuts'), ('Chestnuts'),
  ('Sunflower Seeds'), ('Pumpkin Seeds'), ('Sesame Seeds'), ('Flaxseeds'), ('Chia Seeds'),
  ('Hemp Seeds'), ('Poppy Seeds'),
  ('Peanut Butter'), ('Almond Butter'), ('Cashew Butter'), ('Sunflower Butter'), ('Tahini')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Nuts & Seeds' AND top.name = 'Dry Goods'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

UPDATE item SET ingredient_singular_name = 'Almond'        WHERE name = 'Almonds'        AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Walnut'        WHERE name = 'Walnuts'        AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Pecan'         WHERE name = 'Pecans'         AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Cashew'        WHERE name = 'Cashews'        AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Pistachio'     WHERE name = 'Pistachios'     AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Hazelnut'      WHERE name = 'Hazelnuts'      AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Peanut'        WHERE name = 'Peanuts'        AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Macadamia Nut' WHERE name = 'Macadamia Nuts' AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Brazil Nut'    WHERE name = 'Brazil Nuts'    AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Chestnut'      WHERE name = 'Chestnuts'      AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Pine Nut'      WHERE name = 'Pine Nuts'      AND chef_id IS NULL;

-- ===========================================================================
-- DRY GOODS — Dried Legumes
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Green Lentils'), ('Red Lentils'), ('French Lentils'), ('Black Lentils'),
  ('Dried Chickpeas'), ('Dried Black Beans'), ('Dried Kidney Beans'),
  ('Dried Cannellini Beans'), ('Dried Navy Beans'), ('Dried Pinto Beans'),
  ('Dried Great Northern Beans'), ('Split Peas'), ('Dried Fava Beans'),
  ('Dried Adzuki Beans'), ('Dried Mung Beans'), ('Dried Black Eyed Peas')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Dried Legumes' AND top.name = 'Dry Goods'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();


-- ===========================================================================
-- BAKERY — Bread
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Sandwich Bread'), ('Sourdough'), ('Baguettes'), ('Pita'), ('Flour Tortillas'),
  ('Corn Tortillas'), ('Naan'), ('Ciabatta'), ('Focaccia'), ('English Muffins'),
  ('Bagels'), ('Brioche'), ('Challah'), ('Rye Bread'), ('Whole Wheat Bread'),
  ('Lavash'), ('Injera')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Bread' AND top.name = 'Bakery'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

UPDATE item SET ingredient_singular_name = 'Baguette' WHERE name = 'Baguettes' AND chef_id IS NULL;
UPDATE item SET ingredient_singular_name = 'Bagel'    WHERE name = 'Bagels'    AND chef_id IS NULL;

-- ===========================================================================
-- BAKERY — Pastry
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES ('Croissants'), ('Puff Pastry'), ('Phyllo Dough'), ('Pie Crust')) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Pastry' AND top.name = 'Bakery'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

UPDATE item SET ingredient_singular_name = 'Croissant' WHERE name = 'Croissants' AND chef_id IS NULL;


-- ===========================================================================
-- BAKING & SPICES — Baking
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('All Purpose Flour'), ('Bread Flour'), ('Cake Flour'), ('Whole Wheat Flour'),
  ('Almond Flour'), ('Rye Flour'), ('Spelt Flour'), ('Gluten Free Flour'), ('00 Flour'),
  ('Sugar'), ('Granulated Sugar'), ('Brown Sugar'), ('Dark Brown Sugar'), ('Powdered Sugar'),
  ('Raw Sugar'), ('Turbinado Sugar'),
  ('Honey'), ('Maple Syrup'), ('Agave Nectar'), ('Molasses'), ('Corn Syrup'), ('Golden Syrup'),
  ('Baking Powder'), ('Baking Soda'), ('Active Dry Yeast'), ('Instant Yeast'), ('Fresh Yeast'),
  ('Dark Chocolate'), ('Semi Sweet Chocolate Chips'), ('Milk Chocolate Chips'),
  ('White Chocolate'), ('Cocoa Powder'), ('Dutch Process Cocoa'), ('Cacao Nibs'),
  ('Vanilla Extract'), ('Almond Extract'), ('Vanilla Bean'), ('Vanilla Paste'),
  ('Cornstarch'), ('Arrowroot'), ('Tapioca Starch'), ('Potato Starch'),
  ('Gelatin'), ('Agar Agar'), ('Pectin'),
  ('Shredded Coconut'), ('Flaked Coconut'), ('Coconut Flour'),
  ('Cream of Tartar'), ('Citric Acid')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Baking' AND top.name = 'Baking & Spices'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- BAKING & SPICES — Dried Herbs & Spices
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Kosher Salt'), ('Sea Salt'), ('Salt'), ('Flaky Salt'), ('Pink Himalayan Salt'),
  ('Black Pepper'), ('White Pepper'), ('Green Peppercorns'), ('Sichuan Peppercorns'),
  ('Red Pepper Flakes'), ('Cayenne'), ('Urfa Biber'), ('Aleppo Pepper'),
  ('Cumin'), ('Ground Cumin'), ('Coriander'), ('Ground Coriander'),
  ('Turmeric'), ('Paprika'), ('Smoked Paprika'), ('Sweet Paprika'), ('Hot Paprika'),
  ('Chili Powder'), ('Ancho Chili Powder'), ('Chipotle Powder'), ('Guajillo Powder'),
  ('Cinnamon'), ('Ground Cinnamon'), ('Nutmeg'), ('Cloves'), ('Allspice'), ('Cardamom'),
  ('Ground Ginger'), ('Mace'), ('Juniper Berries'),
  ('Dried Oregano'), ('Dried Thyme'), ('Dried Rosemary'), ('Dried Basil'),
  ('Bay Leaves'), ('Dried Tarragon'), ('Dried Dill'), ('Dried Sage'), ('Dried Marjoram'),
  ('Garlic Powder'), ('Onion Powder'), ('Celery Salt'), ('Celery Seed'),
  ('Curry Powder'), ('Garam Masala'), ('Za''atar'), ('Sumac'), ('Ras el Hanout'),
  ('Chinese Five Spice'), ('Old Bay'), ('Herbes de Provence'), ('Italian Seasoning'),
  ('Fennel Seeds'), ('Caraway Seeds'), ('Mustard Seeds'), ('Poppy Seeds'),
  ('Saffron'), ('Star Anise'), ('Whole Black Peppercorns'), ('Coriander Seeds'),
  ('Cumin Seeds'), ('Sesame Seeds'), ('Nigella Seeds'), ('Fenugreek')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Dried Herbs & Spices' AND top.name = 'Baking & Spices'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();


-- ===========================================================================
-- FROZEN — Vegetables
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Frozen Peas'), ('Frozen Corn'), ('Frozen Edamame'), ('Frozen Spinach'),
  ('Frozen Broccoli'), ('Frozen Cauliflower'), ('Frozen Mixed Vegetables')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Vegetables' AND top.name = 'Frozen'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- FROZEN — Fruit
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Frozen Strawberries'), ('Frozen Blueberries'), ('Frozen Mango'), ('Frozen Raspberries'),
  ('Frozen Cherries'), ('Frozen Pineapple')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Fruit' AND top.name = 'Frozen'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- FROZEN — Seafood
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES ('Frozen Shrimp'), ('Frozen Fish Fillets'), ('Frozen Scallops')) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Seafood' AND top.name = 'Frozen'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();


-- ===========================================================================
-- BEVERAGES — Wine
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('White Wine'), ('Dry White Wine'), ('Red Wine'), ('Dry Red Wine'),
  ('Dry Sherry'), ('Dry Vermouth'), ('Marsala Wine'), ('Port'), ('Madeira')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Wine' AND top.name = 'Beverages'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- BEVERAGES — Spirits & Mixers
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES ('Bourbon'), ('Brandy'), ('Cognac'), ('Rum'), ('Dark Rum'), ('Vodka'), ('Gin')) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Spirits & Mixers' AND top.name = 'Beverages'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- BEVERAGES — Beer
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES ('Beer'), ('Lager'), ('Stout'), ('Ale')) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Beer' AND top.name = 'Beverages'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- BEVERAGES — Juices & Drinks
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES
  ('Water'), ('Orange Juice'), ('Apple Juice'), ('Pomegranate Juice'), ('Cranberry Juice'), ('Coconut Water')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Juices & Drinks' AND top.name = 'Beverages'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- BEVERAGES — Tea & Coffee
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT v.name, c.id, NULL, TRUE
FROM (VALUES ('Coffee'), ('Espresso'), ('Black Tea'), ('Green Tea'), ('Herbal Tea'), ('Matcha')) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Tea & Coffee' AND top.name = 'Beverages'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();


-- ===========================================================================
-- SUPPLIES — Paper & Foil
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded, kind)
SELECT v.name, c.id, NULL, TRUE, 'supply'
FROM (VALUES
  ('Parchment Paper'), ('Wax Paper'), ('Aluminum Foil'), ('Plastic Wrap'), ('Butcher Paper'),
  ('Cupcake Liners'), ('Piping Bags')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Paper & Foil' AND top.name = 'Supplies'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- SUPPLIES — Kitchen Extras
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded, kind)
SELECT v.name, c.id, NULL, TRUE, 'supply'
FROM (VALUES ('Kitchen Twine'), ('Skewers'), ('Toothpicks'), ('Cheesecloth'), ('Disposable Gloves')) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Kitchen Extras' AND top.name = 'Supplies'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();


-- ===========================================================================
-- HOUSEHOLD — Paper & Plastic
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded, kind)
SELECT v.name, c.id, NULL, TRUE, 'household'
FROM (VALUES
  ('Paper Towels'), ('Napkins'), ('Paper Plates'),
  ('Zip Lock Bags'), ('Food Storage Bags'), ('Garbage Bags')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Paper & Plastic' AND top.name = 'Household'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- HOUSEHOLD — Cleaning
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded, kind)
SELECT v.name, c.id, NULL, TRUE, 'household'
FROM (VALUES
  ('Dish Soap'), ('Dishwasher Detergent'), ('All Purpose Cleaner'),
  ('Sponges'), ('Scrub Brushes'), ('Dish Cloths')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Cleaning' AND top.name = 'Household'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- HOUSEHOLD — Personal Care
-- ===========================================================================

INSERT INTO item (name, catalog_id, chef_id, is_seeded, kind)
SELECT v.name, c.id, NULL, TRUE, 'household'
FROM (VALUES
  ('Toilet Paper'), ('Tissues'), ('Hand Soap'), ('Shampoo'), ('Conditioner'),
  ('Body Wash'), ('Toothpaste'), ('Toothbrushes'), ('Deodorant')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Personal Care' AND top.name = 'Household'
) c
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

UPDATE item SET ingredient_singular_name = 'Toothbrush' WHERE name = 'Toothbrushes' AND chef_id IS NULL;


-- ===========================================================================
-- OTHER — catchall for unresolved import ingredients
-- ===========================================================================

INSERT INTO catalog (name, kind, is_seeded) VALUES
  ('Other', 'food', TRUE)
ON CONFLICT (name, COALESCE(parent_id, -1))
DO UPDATE SET is_seeded = TRUE;

INSERT INTO catalog (name, parent_id, kind, is_seeded)
SELECT 'Other', c.id, 'food', TRUE
FROM catalog c WHERE c.name = 'Other' AND c.parent_id IS NULL
ON CONFLICT (name, COALESCE(parent_id, -1)) DO UPDATE SET is_seeded = TRUE;

INSERT INTO item (name, catalog_id, chef_id, is_seeded)
SELECT 'Other', cat.id, NULL, TRUE
FROM catalog cat
JOIN catalog top ON top.id = cat.parent_id
WHERE cat.name = 'Other' AND top.name = 'Other'
ON CONFLICT (name, catalog_id) WHERE chef_id IS NULL
DO UPDATE SET seeded_at = NOW();

-- ===========================================================================
-- Phase 1: Collapse chef copies into matching seeded items
-- Phase 2: Remove seeded items dropped from the list
-- ===========================================================================

-- Ensure first-time inserts (seeded_at IS NULL) are treated as touched this
-- run so the Phase 1 loop below can find and promote chef copies of them.
UPDATE item SET seeded_at = NOW()
WHERE chef_id IS NULL AND is_seeded = TRUE AND seeded_at IS NULL;

DO $$
DECLARE
  seeded      RECORD;
  chef_copy   RECORD;
  removed     RECORD;
  chef_rec    RECORD;
  new_item_id BIGINT;
BEGIN

  -- Phase 1 -----------------------------------------------------------------
  FOR seeded IN
    SELECT id, name, catalog_id, ingredient_singular_name
    FROM item
    WHERE chef_id IS NULL
      AND is_seeded = TRUE
      AND seeded_at = NOW()
  LOOP
    FOR chef_copy IN
      SELECT fi.id, fi.chef_id
      FROM item fi
      WHERE fi.name = seeded.name
        AND fi.catalog_id = seeded.catalog_id
        AND fi.chef_id IS NOT NULL
        AND (fi.ingredient_singular_name IS NULL
             OR fi.ingredient_singular_name = seeded.ingredient_singular_name)
    LOOP
      UPDATE recipe_item SET item_id = seeded.id WHERE item_id = chef_copy.id;

      DELETE FROM pantry_item
        WHERE item_id = chef_copy.id
          AND EXISTS (
            SELECT 1 FROM pantry_item pi2
            WHERE pi2.pantry_id = pantry_item.pantry_id AND pi2.item_id = seeded.id
          );
      UPDATE pantry_item SET item_id = seeded.id WHERE item_id = chef_copy.id;

      UPDATE shop_item SET item_id = seeded.id WHERE item_id = chef_copy.id;

      DELETE FROM item WHERE id = chef_copy.id;
    END LOOP;
  END LOOP;

  -- Phase 2 -----------------------------------------------------------------
  FOR removed IN
    SELECT id, name, catalog_id, ingredient_singular_name
    FROM item
    WHERE chef_id IS NULL
      AND is_seeded = TRUE
      AND deleted_at IS NULL
      AND seeded_at < NOW()
  LOOP
    FOR chef_rec IN
      SELECT DISTINCT r.chef_id
      FROM recipe_item i
      JOIN recipe r ON i.recipe_id = r.id
      WHERE i.item_id = removed.id
    LOOP
      SELECT id INTO new_item_id
      FROM item
      WHERE name = removed.name
        AND catalog_id = removed.catalog_id
        AND chef_id = chef_rec.chef_id;

      IF new_item_id IS NULL THEN
        INSERT INTO item (name, catalog_id, chef_id, is_seeded, ingredient_singular_name)
        VALUES (removed.name, removed.catalog_id, chef_rec.chef_id, FALSE,
                removed.ingredient_singular_name)
        RETURNING id INTO new_item_id;
      END IF;

      UPDATE recipe_item
        SET item_id = new_item_id
        FROM recipe r
        WHERE recipe_item.item_id = removed.id
          AND recipe_item.recipe_id = r.id
          AND r.chef_id = chef_rec.chef_id;

      DELETE FROM pantry_item pi
        USING pantry p
        WHERE pi.pantry_id = p.id
          AND p.chef_id = chef_rec.chef_id
          AND pi.item_id = removed.id
          AND EXISTS (
            SELECT 1 FROM pantry_item pi2
            WHERE pi2.pantry_id = pi.pantry_id AND pi2.item_id = new_item_id
          );
      UPDATE pantry_item pi
        SET item_id = new_item_id
        FROM pantry p
        WHERE pi.pantry_id = p.id
          AND p.chef_id = chef_rec.chef_id
          AND pi.item_id = removed.id;

      UPDATE shop_item gi
        SET item_id = new_item_id
        FROM shop g
        WHERE gi.shop_id = g.id
          AND g.chef_id = chef_rec.chef_id
          AND gi.item_id = removed.id;
    END LOOP;

    UPDATE item SET deleted_at = NOW() WHERE id = removed.id;
  END LOOP;

END;
$$ LANGUAGE plpgsql;
