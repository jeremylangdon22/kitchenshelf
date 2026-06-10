---
name: Backwards compatibility — never introduce breaking changes
description: All schema and API changes must be backwards compatible; additive first, destructive only after old code is gone
type: feedback
---

Every change must be backwards compatible. Never introduce a breaking change in a single deploy.

**Why:** Migrations run before code deploys. If a migration removes or renames something the running code depends on, prod breaks in the window between migration and code deploy. Same applies to API changes — Vercel may serve new frontend against old Lambda briefly.

**How to apply:**

- **Schema:** Always additive first — add new columns/tables, never rename or drop in the same migration as the code change that introduces the replacement. Drop only in a follow-up migration after the old-referencing code is deployed and gone.
- **tRPC procedures:** Never rename or remove a procedure input field in place — add the new field alongside the old, migrate callers, then drop the old field in a subsequent release.
- **Procedure names:** Never remove or rename a tRPC procedure in the same deploy as the frontend change that stops calling it. Remove only after the frontend change is live.
- **Flag it:** When a change is not backwards compatible as written, stop and call it out before proceeding. Propose the expand/contract sequence instead.
