CREATE TABLE chef_event (
  id          BIGSERIAL PRIMARY KEY,
  chef_id     BIGINT NOT NULL REFERENCES chef(id),
  event_type  VARCHAR(64) NOT NULL,
  metadata    JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX chef_event_chef_id_idx ON chef_event (chef_id, created_at DESC);
