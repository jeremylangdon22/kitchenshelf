-- Store asset URL (Cloudinary) instead of binary data in Postgres.
-- snowflake_stage_path is made nullable (retained for reference only).
ALTER TABLE asset
    ALTER COLUMN snowflake_stage_path DROP NOT NULL,
    ADD COLUMN url TEXT;
