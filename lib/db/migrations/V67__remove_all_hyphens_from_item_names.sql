-- Convention: no hyphens in item.name. Replace hyphens with spaces across all catalog items.

UPDATE item SET name = replace(name, '-', ' ')
WHERE chef_id IS NULL AND name LIKE '%-%' AND deleted_at IS NULL;
