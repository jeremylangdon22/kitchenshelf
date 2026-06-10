-- Seed standard cooking units
-- is_convertible = true: participates in quantity scaling (3 tsp → 1 Tbsp, etc.)
-- is_convertible = false: count-based or vague; scaling flags as approximate

INSERT INTO unit (name, is_convertible) VALUES
  ('tsp',     TRUE),
  ('Tbsp',    TRUE),
  ('cup',     TRUE),
  ('fl oz',   TRUE),
  ('oz',      TRUE),
  ('lb',      TRUE),
  ('g',       TRUE),
  ('kg',      TRUE),
  ('ml',      TRUE),
  ('L',       TRUE),
  ('pinch',   FALSE),
  ('dash',    FALSE),
  ('clove',   FALSE),
  ('whole',   FALSE),
  ('bunch',   FALSE),
  ('handful', FALSE),
  ('sprig',   FALSE),
  ('stalk',   FALSE),
  ('slice',   FALSE),
  ('piece',   FALSE),
  ('can',     FALSE),
  ('package', FALSE)
ON CONFLICT DO NOTHING;
