CREATE TABLE item_part (
  id           SERIAL PRIMARY KEY,
  item_id      INTEGER NOT NULL REFERENCES item(id),
  expression   TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX item_part_expression_item ON item_part (item_id, lower(expression));
CREATE INDEX item_part_expression_idx ON item_part (lower(expression));
