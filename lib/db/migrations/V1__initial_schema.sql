-- V1__initial_schema.sql
-- Gourmise initial schema — all v1 tables
--
-- Schema layout:
--   core   — all authenticated app tables (chef, recipe, pantry, etc.)
--   public — unauthenticated/public-facing tables (waitlist)
--            limited DB user with INSERT-only access; open to all IPs

CREATE SCHEMA IF NOT EXISTS core;

-- ---------------------------------------------------------------------------
-- asset
-- ---------------------------------------------------------------------------
CREATE TABLE asset (
    id                   BIGSERIAL PRIMARY KEY,
    snowflake_stage_path TEXT        NOT NULL,
    mime_type            TEXT        NOT NULL,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- chef
-- ---------------------------------------------------------------------------
CREATE TABLE chef (
    id                   BIGSERIAL PRIMARY KEY,
    external_uid         TEXT        NOT NULL UNIQUE,
    external_clerk_uid   TEXT        NOT NULL UNIQUE,
    first_name           TEXT        NOT NULL,
    last_name            TEXT        NOT NULL,
    handle               TEXT        NOT NULL,
    bio                  TEXT,
    avatar_asset_id      BIGINT      REFERENCES asset(id),
    email_address        TEXT        NOT NULL UNIQUE,
    joined_at            TIMESTAMPTZ,
    is_deleted           BOOLEAN     NOT NULL DEFAULT FALSE,
    deleted_at           TIMESTAMPTZ,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- chef_link
-- ---------------------------------------------------------------------------
CREATE TABLE chef_link (
    id         BIGSERIAL PRIMARY KEY,
    chef_id    BIGINT      NOT NULL REFERENCES chef(id),
    label      TEXT        NOT NULL,
    url        TEXT        NOT NULL,
    position   INTEGER     NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- chef_submission_email
-- ---------------------------------------------------------------------------
CREATE TABLE chef_submission_email (
    id            BIGSERIAL PRIMARY KEY,
    chef_id       BIGINT      NOT NULL REFERENCES chef(id),
    email_address TEXT        NOT NULL UNIQUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- waitlist  (public schema — accessible by waitlist_writer role)
-- ---------------------------------------------------------------------------
CREATE TABLE public.waitlist (
    id            BIGSERIAL PRIMARY KEY,
    email_address TEXT        NOT NULL UNIQUE,
    first_name    TEXT        NOT NULL,
    last_name     TEXT        NOT NULL,
    note          TEXT,
    internal_note TEXT,
    activated_at  TIMESTAMPTZ,
    chef_id       BIGINT      REFERENCES core.chef(id),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- kitchen
-- ---------------------------------------------------------------------------
CREATE TABLE kitchen (
    id                 BIGSERIAL PRIMARY KEY,
    external_uid       TEXT        NOT NULL UNIQUE,
    name               TEXT        NOT NULL,
    created_by_chef_id BIGINT      NOT NULL REFERENCES chef(id),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- kitchen_chef
-- ---------------------------------------------------------------------------
CREATE TABLE kitchen_chef (
    id         BIGSERIAL PRIMARY KEY,
    kitchen_id BIGINT      NOT NULL REFERENCES kitchen(id),
    chef_id    BIGINT      NOT NULL REFERENCES chef(id),
    role       TEXT        NOT NULL DEFAULT 'member', -- admin | member
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (kitchen_id, chef_id)
);

-- ---------------------------------------------------------------------------
-- unit
-- ---------------------------------------------------------------------------
CREATE TABLE unit (
    id             BIGSERIAL PRIMARY KEY,
    name           TEXT        NOT NULL UNIQUE,
    is_convertible BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- food_item
-- ---------------------------------------------------------------------------
CREATE TABLE food_item (
    id              BIGSERIAL PRIMARY KEY,
    parent_id       BIGINT      REFERENCES food_item(id),
    chef_id         BIGINT      REFERENCES chef(id),  -- null = platform-wide
    name            TEXT        NOT NULL,
    grocery_section TEXT,                              -- set on leaf nodes only
    needs_review    BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- unit_conversion
-- ---------------------------------------------------------------------------
CREATE TABLE unit_conversion (
    id           BIGSERIAL PRIMARY KEY,
    food_item_id BIGINT      REFERENCES food_item(id), -- null = generic conversion
    from_unit_id BIGINT      NOT NULL REFERENCES unit(id),
    to_unit_id   BIGINT      NOT NULL REFERENCES unit(id),
    multiplier   NUMERIC     NOT NULL,
    threshold    NUMERIC,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- recipe
-- ---------------------------------------------------------------------------
CREATE TABLE recipe (
    id            BIGSERIAL PRIMARY KEY,
    external_uid  TEXT        NOT NULL UNIQUE,
    chef_id       BIGINT      NOT NULL REFERENCES chef(id),
    title         TEXT        NOT NULL,
    description   TEXT,
    serving_count INTEGER,
    note          TEXT,
    status        TEXT        NOT NULL DEFAULT 'draft', -- draft | published
    search_vector TSVECTOR,
    is_deleted    BOOLEAN     NOT NULL DEFAULT FALSE,
    deleted_at    TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX recipe_search_idx ON recipe USING GIN(search_vector);

-- ---------------------------------------------------------------------------
-- ingredient_group
-- ---------------------------------------------------------------------------
CREATE TABLE ingredient_group (
    id         BIGSERIAL PRIMARY KEY,
    recipe_id  BIGINT      NOT NULL REFERENCES recipe(id),
    name       TEXT        NOT NULL,
    position   INTEGER     NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- ingredient
-- ---------------------------------------------------------------------------
CREATE TABLE ingredient (
    id                  BIGSERIAL PRIMARY KEY,
    ingredient_group_id BIGINT      NOT NULL REFERENCES ingredient_group(id),
    recipe_id           BIGINT      NOT NULL REFERENCES recipe(id),
    food_item_id        BIGINT      REFERENCES food_item(id),
    component_recipe_id BIGINT      REFERENCES recipe(id), -- component recipe (make-or-buy)
    unit_id             BIGINT      REFERENCES unit(id),
    quantity            NUMERIC,
    name                TEXT        NOT NULL,
    preparation         TEXT,
    note                TEXT,
    position            INTEGER     NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- step_group
-- ---------------------------------------------------------------------------
CREATE TABLE step_group (
    id         BIGSERIAL PRIMARY KEY,
    recipe_id  BIGINT      NOT NULL REFERENCES recipe(id),
    name       TEXT        NOT NULL,
    position   INTEGER     NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- step
-- ---------------------------------------------------------------------------
CREATE TABLE step (
    id            BIGSERIAL PRIMARY KEY,
    step_group_id BIGINT      NOT NULL REFERENCES step_group(id),
    instructions  TEXT        NOT NULL,
    note          TEXT,
    position      INTEGER     NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- category_group
-- ---------------------------------------------------------------------------
CREATE TABLE category_group (
    id                 BIGSERIAL PRIMARY KEY,
    name               TEXT        NOT NULL UNIQUE,
    created_by_chef_id BIGINT      REFERENCES chef(id),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- category
-- ---------------------------------------------------------------------------
CREATE TABLE category (
    id                 BIGSERIAL PRIMARY KEY,
    category_group_id  BIGINT      NOT NULL REFERENCES category_group(id),
    name               TEXT        NOT NULL,
    created_by_chef_id BIGINT      REFERENCES chef(id),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (category_group_id, name)
);

-- ---------------------------------------------------------------------------
-- recipe_category
-- ---------------------------------------------------------------------------
CREATE TABLE recipe_category (
    id          BIGSERIAL PRIMARY KEY,
    recipe_id   BIGINT      NOT NULL REFERENCES recipe(id),
    category_id BIGINT      NOT NULL REFERENCES category(id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (recipe_id, category_id)
);

-- ---------------------------------------------------------------------------
-- recipe_tag (deferred — personal chef labels)
-- ---------------------------------------------------------------------------
CREATE TABLE recipe_tag (
    id         BIGSERIAL PRIMARY KEY,
    recipe_id  BIGINT      NOT NULL REFERENCES recipe(id),
    chef_id    BIGINT      NOT NULL REFERENCES chef(id),
    name       TEXT        NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (recipe_id, chef_id, name)
);

-- ---------------------------------------------------------------------------
-- recipe_photo
-- ---------------------------------------------------------------------------
CREATE TABLE recipe_photo (
    id         BIGSERIAL PRIMARY KEY,
    recipe_id  BIGINT      NOT NULL REFERENCES recipe(id),
    asset_id   BIGINT      NOT NULL REFERENCES asset(id),
    is_primary BOOLEAN     NOT NULL DEFAULT FALSE,
    position   INTEGER     NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- cook_log
-- ---------------------------------------------------------------------------
CREATE TABLE cook_log (
    id         BIGSERIAL PRIMARY KEY,
    recipe_id  BIGINT      NOT NULL REFERENCES recipe(id),
    cooked_at  TIMESTAMPTZ NOT NULL,
    note       TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- recipe_share
-- ---------------------------------------------------------------------------
CREATE TABLE recipe_share (
    id                  BIGSERIAL PRIMARY KEY,
    recipe_id           BIGINT      NOT NULL REFERENCES recipe(id),
    scope               TEXT        NOT NULL, -- feed | chef | kitchen
    shared_with_chef_id BIGINT      REFERENCES chef(id),
    shared_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- post
-- ---------------------------------------------------------------------------
CREATE TABLE post (
    id         BIGSERIAL PRIMARY KEY,
    chef_id    BIGINT      NOT NULL REFERENCES chef(id),
    body       TEXT,
    recipe_id  BIGINT      REFERENCES recipe(id),
    posted_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- post_photo
-- ---------------------------------------------------------------------------
CREATE TABLE post_photo (
    id         BIGSERIAL PRIMARY KEY,
    post_id    BIGINT      NOT NULL REFERENCES post(id),
    asset_id   BIGINT      NOT NULL REFERENCES asset(id),
    position   INTEGER     NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- post_like
-- ---------------------------------------------------------------------------
CREATE TABLE post_like (
    id         BIGSERIAL PRIMARY KEY,
    post_id    BIGINT      NOT NULL REFERENCES post(id),
    chef_id    BIGINT      NOT NULL REFERENCES chef(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (post_id, chef_id)
);

-- ---------------------------------------------------------------------------
-- post_comment
-- ---------------------------------------------------------------------------
CREATE TABLE post_comment (
    id         BIGSERIAL PRIMARY KEY,
    post_id    BIGINT      NOT NULL REFERENCES post(id),
    chef_id    BIGINT      NOT NULL REFERENCES chef(id),
    body       TEXT        NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- chef_follow
-- ---------------------------------------------------------------------------
CREATE TABLE chef_follow (
    id                BIGSERIAL PRIMARY KEY,
    follower_chef_id  BIGINT      NOT NULL REFERENCES chef(id),
    followed_chef_id  BIGINT      NOT NULL REFERENCES chef(id),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (follower_chef_id, followed_chef_id)
);

-- ---------------------------------------------------------------------------
-- reference
-- ---------------------------------------------------------------------------
CREATE TABLE reference (
    id                  BIGSERIAL PRIMARY KEY,
    chef_id             BIGINT      NOT NULL REFERENCES chef(id),
    url                 TEXT,
    post_id             BIGINT      REFERENCES post(id),
    title               TEXT,
    content             TEXT,
    snapshot_asset_id   BIGINT      REFERENCES asset(id),
    screenshot_asset_id BIGINT      REFERENCES asset(id),
    search_vector       TSVECTOR,
    actioned_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX reference_search_idx ON reference USING GIN(search_vector);

-- ---------------------------------------------------------------------------
-- recipe_reference
-- ---------------------------------------------------------------------------
CREATE TABLE recipe_reference (
    id           BIGSERIAL PRIMARY KEY,
    recipe_id    BIGINT      NOT NULL REFERENCES recipe(id),
    reference_id BIGINT      NOT NULL REFERENCES reference(id),
    position     INTEGER     NOT NULL DEFAULT 0,
    note         TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (recipe_id, reference_id)
);

-- ---------------------------------------------------------------------------
-- import_job
-- ---------------------------------------------------------------------------
CREATE TABLE import_job (
    id               BIGSERIAL PRIMARY KEY,
    chef_id          BIGINT      NOT NULL REFERENCES chef(id),
    input_type       TEXT        NOT NULL, -- url | file | email | post
    input_url        TEXT,
    input_asset_id   BIGINT      REFERENCES asset(id),
    status           TEXT        NOT NULL DEFAULT 'pending', -- pending | scraping | parsing | complete | failed
    error_message    TEXT,
    result_recipe_id BIGINT      REFERENCES recipe(id),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- pantry
-- ---------------------------------------------------------------------------
CREATE TABLE pantry (
    id         BIGSERIAL PRIMARY KEY,
    chef_id    BIGINT      NOT NULL REFERENCES chef(id),
    kitchen_id BIGINT      REFERENCES kitchen(id),
    name       TEXT        NOT NULL,
    is_default BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- pantry_item
-- ---------------------------------------------------------------------------
CREATE TABLE pantry_item (
    id           BIGSERIAL PRIMARY KEY,
    pantry_id    BIGINT      NOT NULL REFERENCES pantry(id),
    food_item_id BIGINT      NOT NULL REFERENCES food_item(id),
    quantity     NUMERIC,
    unit_id      BIGINT      REFERENCES unit(id),
    is_staple    BOOLEAN     NOT NULL DEFAULT FALSE,
    is_low       BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (pantry_id, food_item_id)
);

-- ---------------------------------------------------------------------------
-- grocery
-- ---------------------------------------------------------------------------
CREATE TABLE grocery (
    id         BIGSERIAL PRIMARY KEY,
    chef_id    BIGINT      NOT NULL REFERENCES chef(id),
    pantry_id  BIGINT      NOT NULL REFERENCES pantry(id),
    name       TEXT        NOT NULL,
    is_active  BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- grocery_recipe
-- ---------------------------------------------------------------------------
CREATE TABLE grocery_recipe (
    id         BIGSERIAL PRIMARY KEY,
    grocery_id BIGINT      NOT NULL REFERENCES grocery(id),
    recipe_id  BIGINT      NOT NULL REFERENCES recipe(id),
    serving_count INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (grocery_id, recipe_id)
);

-- ---------------------------------------------------------------------------
-- grocery_item
-- ---------------------------------------------------------------------------
CREATE TABLE grocery_item (
    id           BIGSERIAL PRIMARY KEY,
    grocery_id   BIGINT      NOT NULL REFERENCES grocery(id),
    food_item_id BIGINT      REFERENCES food_item(id),
    name         TEXT        NOT NULL,
    quantity     NUMERIC,
    unit_id      BIGINT      REFERENCES unit(id),
    note         TEXT,
    is_checked   BOOLEAN     NOT NULL DEFAULT FALSE,
    source       TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- platform_config
-- ---------------------------------------------------------------------------
CREATE TABLE platform_config (
    key        TEXT        PRIMARY KEY,
    value      TEXT        NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed default platform config values
INSERT INTO platform_config (key, value) VALUES
    ('post_expiry_days', '30');
