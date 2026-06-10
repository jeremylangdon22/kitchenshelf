-- The repeatable seed re-ran before the seed file was updated with the V61 renames,
-- producing duplicate hyphenated rows. These orphans have no recipe_item references.

DELETE FROM item WHERE chef_id IS NULL AND name = 'All-Purpose Flour';
DELETE FROM item WHERE chef_id IS NULL AND name = 'Flat-Leaf Parsley';
