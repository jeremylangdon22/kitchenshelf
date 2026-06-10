ALTER TABLE unit ADD COLUMN plural_name TEXT NOT NULL DEFAULT '';

UPDATE unit SET plural_name = name WHERE name IN ('tsp', 'tbsp', 'fl oz', 'oz', 'g', 'kg', 'ml', 'L', 'whole');
UPDATE unit SET plural_name = 'cups'     WHERE name = 'cup';
UPDATE unit SET plural_name = 'lbs'      WHERE name = 'lb';
UPDATE unit SET plural_name = 'pinches'  WHERE name = 'pinch';
UPDATE unit SET plural_name = 'dashes'   WHERE name = 'dash';
UPDATE unit SET plural_name = 'cloves'   WHERE name = 'clove';
UPDATE unit SET plural_name = 'bunches'  WHERE name = 'bunch';
UPDATE unit SET plural_name = 'handfuls' WHERE name = 'handful';
UPDATE unit SET plural_name = 'sprigs'   WHERE name = 'sprig';
UPDATE unit SET plural_name = 'stalks'   WHERE name = 'stalk';
UPDATE unit SET plural_name = 'slices'   WHERE name = 'slice';
UPDATE unit SET plural_name = 'pieces'   WHERE name = 'piece';
UPDATE unit SET plural_name = 'cans'     WHERE name = 'can';
UPDATE unit SET plural_name = 'packages' WHERE name = 'package';
