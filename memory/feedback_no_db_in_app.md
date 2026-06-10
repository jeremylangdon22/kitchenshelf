---
name: No direct DB access in app or www
description: Apps must never connect to Postgres directly — all data access goes through the API
type: feedback
---

The Next.js app (and www) must NEVER have direct database access. Do not add `@gourmise/db`, `postgres`, or `DATABASE_URL` to any app package.

**Why:** All business logic and data access lives in the API (Lambda). Apps are pure rendering layers that talk to the API via tRPC. Giving apps DB access breaks this boundary, duplicates auth/permission logic, and creates a second uncontrolled data access path.

**How to apply:** If a feature needs data that seems hard to get through tRPC (e.g. serving binary assets), find an API-side solution — a dedicated endpoint, a tRPC query returning base64, or a signed URL pattern — rather than adding DB access to the app.
