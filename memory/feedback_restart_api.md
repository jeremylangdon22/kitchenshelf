---
name: Restart API server after changes
description: All local servers run via pnpm dev in one terminal — tell Rebecca to restart pnpm dev after API or seed changes
type: feedback
---

After making changes to the API (`app/api`) or running a migration/seed, tell Rebecca to restart `pnpm dev`. Do not attempt to run server commands — all local servers run together in a single terminal window with `pnpm dev`.

**Why:** Rebecca runs all servers (app, API, admin, etc.) together with `pnpm dev`; individual server commands would conflict. API does not hot-reload — a restart is always needed after code or schema changes.

**How to apply:** After any API code change or migration, say: "Restart `pnpm dev` to pick up the changes."
