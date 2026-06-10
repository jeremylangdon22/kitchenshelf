-- V61 renamed "All-Purpose Flour" and "Flat-Leaf Parsley" to remove hyphens.
-- The repeatable seed's Phase 2 then soft-deleted the renamed items because
-- they no longer matched the (now-fixed) seed's name list. Restore them.

UPDATE item SET deleted_at = NULL
WHERE chef_id IS NULL AND name IN ('All Purpose Flour', 'Flat Leaf Parsley');
