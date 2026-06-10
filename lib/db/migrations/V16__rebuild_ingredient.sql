DROP TABLE ingredient;
DROP TABLE ingredient_group;

CREATE TABLE ingredient (
    id                  BIGSERIAL    PRIMARY KEY,
    recipe_id           BIGINT       NOT NULL REFERENCES recipe(id),
    position            INTEGER      NOT NULL DEFAULT 0,
    kind                VARCHAR      NOT NULL DEFAULT 'ingredient'
                            CHECK (kind IN ('ingredient', 'text', 'section')),
    count               NUMERIC,
    quantity            NUMERIC,
    unit_id             BIGINT       REFERENCES unit(id),
    preparation         TEXT,
    food_item_id        BIGINT       REFERENCES food_item(id),
    name                TEXT         NOT NULL DEFAULT '',
    note                TEXT,
    component_recipe_id BIGINT       REFERENCES recipe(id),
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
