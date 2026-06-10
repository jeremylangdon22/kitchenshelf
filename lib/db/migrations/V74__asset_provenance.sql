-- Fix reference_photo FK so deleting an asset is blocked if any photo references it
ALTER TABLE reference_photo DROP CONSTRAINT reference_photo_asset_id_fkey;
ALTER TABLE reference_photo ADD CONSTRAINT reference_photo_asset_id_fkey
    FOREIGN KEY (asset_id) REFERENCES asset(id);

-- Asset provenance and credit
ALTER TABLE asset ADD COLUMN source_type TEXT CHECK (source_type IN ('url', 'pdf', 'upload', 'email'));
ALTER TABLE asset ADD COLUMN source_url TEXT;
ALTER TABLE asset ADD COLUMN source_pdf_name TEXT;
ALTER TABLE asset ADD COLUMN credit TEXT;
