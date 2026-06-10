CREATE TABLE item_alias (
  id           SERIAL PRIMARY KEY,
  item_id      INTEGER NOT NULL REFERENCES item(id),
  expression   TEXT NOT NULL,
  is_preferred BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- at most one preferred alias per item
CREATE UNIQUE INDEX item_alias_one_preferred ON item_alias (item_id) WHERE is_preferred = TRUE;

-- fast parser lookup by expression
CREATE INDEX item_alias_expression_idx ON item_alias (lower(expression));
