DROP TABLE step;
DROP TABLE step_group;

CREATE TABLE step (
    id          BIGSERIAL    PRIMARY KEY,
    recipe_id   BIGINT       NOT NULL REFERENCES recipe(id),
    position    INTEGER      NOT NULL DEFAULT 0,
    kind        VARCHAR      NOT NULL DEFAULT 'step'
                    CHECK (kind IN ('step', 'section')),
    instruction TEXT         NOT NULL DEFAULT '',
    note        TEXT,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
