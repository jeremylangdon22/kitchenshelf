ALTER TABLE reference ADD COLUMN source_url TEXT;

UPDATE reference SET source_url = url;

UPDATE reference SET url = regexp_replace(url, '[?#].*$', '')
WHERE url IS NOT NULL;

-- Remove older duplicates that arise after query-string stripping, keeping newest per chef
DELETE FROM reference
WHERE id IN (
  SELECT id FROM (
    SELECT id,
      ROW_NUMBER() OVER (PARTITION BY chef_id, url ORDER BY created_at DESC) AS rn
    FROM reference
    WHERE url IS NOT NULL
  ) ranked
  WHERE rn > 1
);

CREATE UNIQUE INDEX reference_chef_url_unique ON reference (chef_id, url)
WHERE url IS NOT NULL;
