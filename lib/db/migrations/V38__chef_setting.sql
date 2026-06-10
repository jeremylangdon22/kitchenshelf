CREATE TABLE chef_setting (
  chef_id INTEGER NOT NULL REFERENCES chef(id),
  key     TEXT    NOT NULL,
  value   TEXT    NOT NULL,
  PRIMARY KEY (chef_id, key)
);
