---
name: post-prod
description: Post-prod-deploy cleanup checklist — surface backwards-compat items that are now safe to remove
context: fork
---

Run this after every prod release to surface cleanup work that becomes safe once the new code is live in production.

## 1. Latest prod tag

```
git tag --sort=-version:refname | head -5
```

Report the latest prod tag and when it was pushed.

## 2. Find backwards-compat markers

Search for items explicitly flagged for post-deploy cleanup:

```
grep -rn "drop in a future migration\|backwards compat\|backwards-compat\|can be dropped\|superseded by\|TODO.*drop\|TODO.*remove after" \
  --include="*.md" --include="*.sql" --include="*.ts" \
  --exclude-dir=node_modules --exclude-dir=.turbo \
  .
```

## 3. Check memory notes

Read `memory/MEMORY.md` and scan any diagram or project files for notes about deferred cleanup — columns to drop, old procedures to remove, deprecated patterns.

## 4. Report

Output a checklist of cleanup items. For each item:
- What needs to be removed (table, column, procedure, code)
- Where it is (file + line if possible)
- Why it was kept (backwards compat for which deploy)

Format:

### Cleanup checklist

| Item | Location | Notes |
|---|---|---|
| `is_low` column on `pantry_item` | `V38__drop_is_low.sql` (to be written) | superseded by `low_level`; kept for backwards compat through v0.4.6 deploy |
| … | … | … |

If nothing is found, say so clearly: "No cleanup items found."

## 5. Offer to act

Ask the user: "Want me to write the migration / remove the code for any of these now?"
