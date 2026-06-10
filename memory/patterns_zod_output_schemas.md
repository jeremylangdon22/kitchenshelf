---
name: patterns_zod_output_schemas
description: Zod output schema conventions for tRPC procedures — coerce rules for postgres.js runtime types
metadata:
  type: feedback
---

`postgres.js` returns DB integers as JavaScript `BigInt` and timestamps as `Date` objects at runtime. Zod's strict validators reject these.

**Rules for all output schemas:**
- Integer/bigint columns → `z.coerce.number()` (not `z.number()`)
- Timestamp columns (`created_at`, `updated_at`, etc.) → `z.coerce.string()` (not `z.string()`)
- Nullable integers → `z.coerce.number().nullable()`
- `{ success: true }` returns → `z.object({ success: z.literal(true) })` and return `true as const` in handler

**Why:** `z.number()` rejects BigInt, causing a 500 "Output validation failed" at runtime even though TypeScript compiles clean (the SQL generic type annotation is `number` but the actual JS value is `BigInt`).

**How to apply:** Any time a new `.output()` schema is written for a procedure that queries the DB, use these coerce variants for numeric and date fields.
