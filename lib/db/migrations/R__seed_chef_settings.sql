INSERT INTO chef_setting (chef_id, key, value)
SELECT c.id, 'log_level', 'normal'
FROM chef c
WHERE NOT EXISTS (
  SELECT 1 FROM chef_setting cs WHERE cs.chef_id = c.id AND cs.key = 'log_level'
);

INSERT INTO chef_setting (chef_id, key, value)
SELECT c.id, 'dominant_hand', 'right'
FROM chef c
WHERE NOT EXISTS (
  SELECT 1 FROM chef_setting cs WHERE cs.chef_id = c.id AND cs.key = 'dominant_hand'
);
