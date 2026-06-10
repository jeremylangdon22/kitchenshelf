-- Prevent duplicate platform food items (chef_id IS NULL)
-- COALESCE handles NULL parent_id since NULL != NULL in unique comparisons
CREATE UNIQUE INDEX food_item_platform_name_unique
  ON food_item (name, COALESCE(parent_id, -1))
  WHERE chef_id IS NULL;
