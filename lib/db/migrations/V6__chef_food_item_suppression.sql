CREATE TABLE chef_food_item_suppression (
  chef_id      BIGINT NOT NULL REFERENCES chef(id),
  food_item_id BIGINT NOT NULL REFERENCES food_item(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (chef_id, food_item_id)
);
