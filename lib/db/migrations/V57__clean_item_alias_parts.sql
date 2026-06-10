-- Remove part-of-whole expressions from item_alias now that they live in item_part.
DELETE FROM item_alias
WHERE expression IN (SELECT expression FROM item_part);
