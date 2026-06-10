ALTER TABLE pantry_item ADD COLUMN low_level TEXT DEFAULT NULL;

UPDATE pantry_item SET low_level = 'low' WHERE is_low = TRUE;
