-- item.name convention: no hyphens except universally hyphenated proper names
-- (e.g. Parmigiano-Reggiano). Parser normalizes hyphens to spaces at match time.

UPDATE item SET name = 'All Purpose Flour'  WHERE lower(name) = 'all-purpose flour'  AND chef_id IS NULL;
UPDATE item SET name = 'Flat Leaf Parsley'  WHERE lower(name) = 'flat-leaf parsley'  AND chef_id IS NULL;
