-- Replace reference.post_id FK with a post_reference join table.
-- Join tables keep entities independent — truncating post or recipe never touches reference.

CREATE TABLE post_reference (
    id           BIGSERIAL   PRIMARY KEY,
    post_id      BIGINT      NOT NULL REFERENCES post(id),
    reference_id BIGINT      NOT NULL REFERENCES reference(id),
    position     INTEGER     NOT NULL DEFAULT 0,
    note         TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (post_id, reference_id)
);

ALTER TABLE reference DROP COLUMN post_id;
