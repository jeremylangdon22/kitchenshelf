-- Repeatable migration: system-managed item part seed data
-- Requires V56 (item_part table), V68 (ingredient_singular_name column)
-- Delete-and-reinsert so stale rows never accumulate (all parts are system-managed)
--
-- Convention: name = canonical/plural form; ingredient_singular_name = singular for
-- countable parts (NULL for uncountable). Parser builds lookup map from both columns.

DELETE FROM item_part;

INSERT INTO item_part (name, ingredient_singular_name, item_id)
SELECT v.name, v.sing, i.id
FROM (VALUES
  -- Eggs (countable)
  ('Egg Yolks',                     'Egg Yolk',               'Eggs'),
  ('Egg Whites',                    'Egg White',              'Eggs'),

  -- Citrus (uncountable parts)
  ('Lemon Zest',                    NULL,                     'Lemons'),
  ('Lemon Juice',                   NULL,                     'Lemons'),
  ('Fresh Lemon Juice',             NULL,                     'Lemons'),
  ('Freshly Squeezed Lemon Juice',  NULL,                     'Lemons'),
  ('Lime Zest',                     NULL,                     'Limes'),
  ('Lime Juice',                    NULL,                     'Limes'),
  ('Fresh Lime Juice',              NULL,                     'Limes'),
  ('Orange Zest',                   NULL,                     'Oranges'),
  ('Orange Juice',                  NULL,                     'Oranges'),
  ('Fresh Orange Juice',            NULL,                     'Oranges'),

  -- Garlic (countable; two common phrasings, both kept)
  ('Garlic Cloves',                 'Garlic Clove',           'Garlic'),
  ('Cloves of Garlic',              'Clove of Garlic',        'Garlic'),

  -- Ginger (uncountable in recipes)
  ('Fresh Ginger',                  NULL,                     'Ginger'),
  ('Ginger Root',                   NULL,                     'Ginger'),

  -- Herbs (countable leaves)
  ('Parsley Leaves',                'Parsley Leaf',           'Parsley'),
  ('Flat Leaf Parsley Leaves',      'Flat Leaf Parsley Leaf', 'Flat Leaf Parsley'),
  ('Basil Leaves',                  'Basil Leaf',             'Basil'),
  ('Mint Leaves',                   'Mint Leaf',              'Mint'),

  -- Fresh herbs (uncountable; bold the "Fresh X" phrase together, not just X)
  ('Fresh Parsley',                 NULL,                     'Parsley'),
  ('Fresh Basil',                   NULL,                     'Basil'),
  ('Fresh Rosemary',                NULL,                     'Rosemary'),
  ('Fresh Thyme',                   NULL,                     'Thyme'),
  ('Fresh Sage',                    NULL,                     'Sage'),
  ('Fresh Mint',                    NULL,                     'Mint'),
  ('Fresh Cilantro',                NULL,                     'Cilantro'),
  ('Fresh Dill',                    NULL,                     'Dill'),
  ('Fresh Oregano',                 NULL,                     'Oregano'),

  -- Spinach (distinguish fresh from frozen)
  ('Fresh Spinach',                 NULL,                     'Spinach')
) AS v(name, sing, item_name)
JOIN item i ON lower(i.name) = lower(v.item_name) AND i.chef_id IS NULL AND i.catalog_id IS NOT NULL
ON CONFLICT DO NOTHING;
