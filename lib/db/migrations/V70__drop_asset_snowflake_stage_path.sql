-- snowflake_stage_path was never used — assets are served via Cloudinary URLs.
ALTER TABLE asset DROP COLUMN snowflake_stage_path;
