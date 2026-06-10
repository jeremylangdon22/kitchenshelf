-- data BYTEA was added during an abandoned attempt to store images in Postgres.
-- Assets are served via Cloudinary URLs; binary storage in DB is not used.
ALTER TABLE asset DROP COLUMN IF EXISTS data;
