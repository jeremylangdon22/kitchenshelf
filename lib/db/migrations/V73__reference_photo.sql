CREATE TABLE reference_photo (
    id           SERIAL PRIMARY KEY,
    reference_id INTEGER NOT NULL REFERENCES reference(id) ON DELETE CASCADE,
    asset_id     INTEGER NOT NULL REFERENCES asset(id) ON DELETE CASCADE,
    is_primary   BOOLEAN NOT NULL DEFAULT FALSE,
    position     INTEGER NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
