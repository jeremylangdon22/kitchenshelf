-- V2__drop_chef_handle_unique.sql
-- Handle is a display name, not an identifier. Uniqueness is not required
-- since chef profile URLs always include external_uid for lookup.
ALTER TABLE chef DROP CONSTRAINT IF EXISTS chef_handle_key;
