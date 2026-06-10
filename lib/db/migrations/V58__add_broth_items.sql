-- Add Chicken Broth, Beef Broth, and Vegetable Broth as distinct catalog items
-- under the Canned & Jarred subcategory of Dry Goods.

INSERT INTO item (name, catalog_id, chef_id)
SELECT v.name, c.id, NULL
FROM (VALUES
  ('Chicken Broth'),
  ('Beef Broth'),
  ('Vegetable Broth')
) AS v(name)
CROSS JOIN (
  SELECT cat.id FROM catalog cat
  JOIN catalog top ON top.id = cat.parent_id
  WHERE cat.name = 'Canned & Jarred' AND top.name = 'Dry Goods'
) c
WHERE NOT EXISTS (
  SELECT 1 FROM item WHERE lower(name) = lower(v.name) AND chef_id IS NULL
);
