---
name: Test setup
description: How tests are organised across the monorepo — packages, runners, commands
type: reference
---

Four test packages, all using Vitest. Run all at once with `./script/test_local.sh` from repo root.

**`@gourmise/ingest` — unit tests (`lib/ingest/src/`)**
- Ingredient parser, HTML extractor, PDF extractor
- No DB needed
- Fixtures: `lib/ingest/test/fixtures/reference/pdf/` and `.../html/`

**`@gourmise/inbound-email` — unit tests (`job/inbound-email/src/`)**
- Email handler logic
- No DB needed

**`@gourmise/ui` — unit tests (`lib/ui/src/`)**
- Tree utility functions
- No DB needed

**`@gourmise/integration` — integration tests (`test/integration/src/`)**
- Requires real Postgres (`DATABASE_URL` from `.env.local`)
- DB tests: `chef.test.ts`, `food_item_seeder.test.ts`, `recipe.test.ts`, `recipe-import.test.ts`
- tRPC tests: `trpc.chef.test.ts`, `trpc.recipe.test.ts`, `trpc.reference.test.ts`, `trpc.admin.test.ts`
- Shared helpers: `test-helpers.ts` (provisionTestChef, teardownChef), `trpc-caller.ts` (caller factories)

**Other**
- E2E: `test/e2e/` — Playwright (`@gourmise/e2e`), not wired into CI yet
