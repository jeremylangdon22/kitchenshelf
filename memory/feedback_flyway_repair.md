---
name: feedback_flyway_repair
description: Never run $FLYWAY repair before migrate in CI — it silently prevents R__ re-runs
type: feedback
---

Do NOT run `$FLYWAY repair` before `$FLYWAY migrate` in the deploy workflow.

**Why:** Flyway's `repair` command updates the checksum in `flyway_schema_history` to match the current file content. This means when `migrate` runs next, it sees "checksum matches → skip." Repeatable migrations (R__) that had their content changed are silently never re-applied. This was the root cause of `ingredient_search_vector_update()` remaining stale on prod for weeks after a table rename.

**How to apply:** The `$FLYWAY repair` line has been removed from `.github/workflows/deploy.yml`. If a versioned migration's checksum needs fixing (rare/emergency), do it manually. To force a repeatable migration to re-run, add or change a comment in the file — this changes the checksum so Flyway re-applies it.
