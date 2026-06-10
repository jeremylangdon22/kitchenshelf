-- Promote all item_alias entries to first-class catalog items.
-- Each item is placed in the same catalog category as its counterpart.
-- Countable plurals get ingredient_singular_name / ingredient_plural_name.

-- Dry Goods — Canned & Jarred
INSERT INTO item (name, catalog_id, chef_id, ingredient_singular_name, ingredient_plural_name)
SELECT v.name, c.id, NULL, v.sing, v.plur
FROM (VALUES
  ('Garbanzo Beans', 'Garbanzo Bean', 'Garbanzo Beans')
) AS v(name, sing, plur)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Canned & Jarred' AND top.name = 'Dry Goods'
) c
WHERE NOT EXISTS (SELECT 1 FROM item WHERE lower(name) = lower(v.name) AND chef_id IS NULL);

-- Produce — Vegetables
INSERT INTO item (name, catalog_id, chef_id, ingredient_singular_name, ingredient_plural_name)
SELECT v.name, c.id, NULL, v.sing, v.plur
FROM (VALUES
  ('Scallions',    'Scallion',     'Scallions'),
  ('Spring Onions','Spring Onion', 'Spring Onions'),
  ('Courgettes',   'Courgette',    'Courgettes'),
  ('Aubergines',   'Aubergine',    'Aubergines')
) AS v(name, sing, plur)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Vegetables' AND top.name = 'Produce'
) c
WHERE NOT EXISTS (SELECT 1 FROM item WHERE lower(name) = lower(v.name) AND chef_id IS NULL);

-- Produce — Fresh Herbs
INSERT INTO item (name, catalog_id, chef_id, ingredient_singular_name, ingredient_plural_name)
SELECT v.name, c.id, NULL, NULL::text, NULL::text
FROM (VALUES
  ('Coriander'),
  ('Italian Parsley')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Fresh Herbs' AND top.name = 'Produce'
) c
WHERE NOT EXISTS (SELECT 1 FROM item WHERE lower(name) = lower(v.name) AND chef_id IS NULL);

-- Dry Goods — Oils
INSERT INTO item (name, catalog_id, chef_id, ingredient_singular_name, ingredient_plural_name)
SELECT v.name, c.id, NULL, NULL::text, NULL::text
FROM (VALUES ('EVOO')) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Oils' AND top.name = 'Dry Goods'
) c
WHERE NOT EXISTS (SELECT 1 FROM item WHERE lower(name) = lower(v.name) AND chef_id IS NULL);

-- Baking & Spices — Baking
INSERT INTO item (name, catalog_id, chef_id, ingredient_singular_name, ingredient_plural_name)
SELECT v.name, c.id, NULL, NULL::text, NULL::text
FROM (VALUES ('AP Flour'), ('Flour')) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Baking' AND top.name = 'Baking & Spices'
) c
WHERE NOT EXISTS (SELECT 1 FROM item WHERE lower(name) = lower(v.name) AND chef_id IS NULL);

-- Dairy & Eggs — Butter
INSERT INTO item (name, catalog_id, chef_id, ingredient_singular_name, ingredient_plural_name)
SELECT v.name, c.id, NULL, NULL::text, NULL::text
FROM (VALUES ('Butter')) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Butter' AND top.name = 'Dairy & Eggs'
) c
WHERE NOT EXISTS (SELECT 1 FROM item WHERE lower(name) = lower(v.name) AND chef_id IS NULL);

-- Dairy & Eggs — Milk & Cream
INSERT INTO item (name, catalog_id, chef_id, ingredient_singular_name, ingredient_plural_name)
SELECT v.name, c.id, NULL, NULL::text, NULL::text
FROM (VALUES ('Milk')) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Milk & Cream' AND top.name = 'Dairy & Eggs'
) c
WHERE NOT EXISTS (SELECT 1 FROM item WHERE lower(name) = lower(v.name) AND chef_id IS NULL);
