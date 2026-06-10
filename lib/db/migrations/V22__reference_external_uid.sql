ALTER TABLE reference ADD COLUMN external_uid TEXT;
UPDATE reference SET external_uid = id::text WHERE external_uid IS NULL;
ALTER TABLE reference ALTER COLUMN external_uid SET NOT NULL;
ALTER TABLE reference ADD CONSTRAINT reference_external_uid_unique UNIQUE (external_uid);
