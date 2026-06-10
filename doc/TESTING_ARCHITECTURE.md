# Gourmise — Testing Architecture

## Overview

| Layer | Tool | DB | External Services |
|---|---|---|---|
| Unit | Vitest | None | Stubbed |
| Integration | Vitest | Local Postgres (Docker) | Stubbed |
| E2E | Playwright | Local Postgres (Docker) | Stubbed |
| Drift (nightly) | Vitest | Real Postgres | Real Cortex + Playwright |

---

## Test Layers

### Unit Tests
Pure logic, no DB, no external calls.

Active packages (run via `./script/test_local.sh`):
- **`@gourmise/ingest`** — ingredient line parsing, PDF/HTML extraction
- **`@gourmise/inbound-email`** — inbound email handler logic
- **`@gourmise/ui`** — tree utilities (`buildTree`, `filterTree`, `filterTreeByPredicate`, sort order)
- **`@gourmise/api`** — tRPC router pure-function logic (e.g. `formatIngredientQuantity`)
- **`@gourmise/app`** — client-side utilities (e.g. `toRecipeSlug`, `uidFromRecipeSlug`)

Planned / not yet active:
- **Diff algorithm** — given two ingredient lists, produces correct new/conflict/same classification
- **Recipe scaling** — multiply quantities by a factor
- **tsvector weight assembly** — correct fields at correct weights

### Integration Tests
Full request through Fastify → tRPC → local Postgres. Covers:

- **tRPC procedures** — called directly via server-side caller, no HTTP overhead:
  ```typescript
  const caller = appRouter.createCaller({ chef: testChef })
  const result = await caller.recipe.search({ keyword: 'chicken', scope: ['mine'] })
  expect(result.recipes).toHaveLength(3)
  ```
- **Authorization** — unauthenticated requests rejected, chefs cannot access other chefs' recipes
- **Input validation** — invalid inputs return correct errors
- **Search queries** — tsvector keyword search + facet filtering against real fixture data
- **`WITH RECURSIVE` facet tree queries** — parent node selection includes all descendants
- **Flyway migrations** — run against local Postgres, verify schema
- **Backwards compatibility** — old API code passes all tests against the newly migrated schema (proves it is safe to deploy migration before code change)

### E2E Tests (Playwright)
Full browser, full stack, local Postgres, stubbed external services.

**In scope:**
- Auth flow — sign in, first login profile setup, redirect behavior
- Import flow — URL → loading → review screen → confirm → recipe in collection
- Merge flow — select recipe, provide source, diff view, accept/reject, confirm
- Search + faceting — keyword search, apply facets, results update correctly
- Recipe detail — view, edit inline, save
- Sharing — share via feed post, share to specific chef, revoke

**Out of scope (for now):**
- Print view — hard to assert meaningfully
- Admin — low risk, covered by integration tests
- Cook log — simple, covered by integration tests

### Drift Tests (Nightly)
Run against real Playwright + real Cortex + real Postgres.

- Scrape known test URLs with real Playwright
- Parse with real Cortex
- Compare structured output against saved fixtures in `test/fixtures/`
- Alert on drift — signals that fixtures need updating or Cortex behavior has changed
- Fixture updates are deliberate, reviewed, and committed — not automatic

---

## The Cortex Seam

All Cortex calls go through a `CortexClient` interface in `lib/cortex`. This is an explicit architectural boundary.

```typescript
interface CortexClient {
  parseRecipe(content: string): Promise<ParsedRecipe>
  assignFoodItem(ingredient: string): Promise<FoodItemAssignment>
  inferCategories(recipe: ParsedRecipe): Promise<CategorySuggestion[]>
  diffIngredients(source: Ingredient[], target: Ingredient[]): Promise<IngredientDiff>
  diffSteps(source: Step[], target: Step[]): Promise<StepDiff>
  ocr(assetPath: string): Promise<string>
}
```

| Implementation | Used when |
|---|---|
| `SnowflakeCortexClient` | Production + staging + drift tests |
| `StubCortexClient` | Unit + integration + E2E tests |
| `RecordingCortexClient` | Capturing real Cortex responses to generate stub fixtures |

`RecordingCortexClient` is run against real Cortex to capture realistic responses, saved as fixtures in `test/fixtures/`, replayed by `StubCortexClient`. This keeps tests realistic without hitting Cortex on every PR.

If Cortex is ever swapped for a direct LLM API (Claude/OpenAI — already planned as fallback), only the implementation changes. The interface and all tests remain unchanged.

---

## Scraper Stub

A lightweight local server that returns canned scrape responses and screenshots for known test URLs. Used in integration and E2E tests. Real Playwright scraping is only used in drift tests.

---

## Test Database

| Test type | DB |
|---|---|
| Unit | No DB |
| Integration | Local Postgres (Docker) |
| E2E | Local Postgres (Docker) |
| Drift | Real Postgres |

Local Postgres is a valid stand-in for the production Postgres instance — 100% compatible for all SQL, FTS, `WITH RECURSIVE`, and Flyway migrations.

**Snowflake-specific features not testable against local Postgres:**
- Cortex functions — covered by `StubCortexClient`
- `GET_PRESIGNED_URL` — stubbed in tests
- Snowflake stages — not needed in tests (local file paths or skipped)

---

## Fixture Data

Fixture seed data lives in `lib/db/seeds/` and is maintained alongside migrations. A meaningful seed dataset requires:

- `item` hierarchy (at minimum: a few leaf nodes covering protein, produce, supply, household)
- `category_group` + `category` (cuisine, meal type, diet, seasons, equipment, occasion)
- A handful of recipes with ingredients, steps, photos, categories, and item assignments
- At least one draft recipe, one published recipe, one feed-shared recipe, one directly shared recipe

Cortex response fixtures live in `test/fixtures/` — updated intentionally when drift tests detect changes.

---

## Lambda Testing

Lambda packaging is not tested in CI — too slow and complex for current scale.

- All Fastify/tRPC behavior tested directly via Vitest integration tests (no Lambda emulation needed)
- esbuild bundling is run as part of the deploy step; bundle failures surface in CI before any Lambda update

---

## What Runs When

### On every PR (current state)
1. Lint
2. Type-check
3. Unit tests (`@gourmise/ingest`, `@gourmise/inbound-email`, `@gourmise/ui`, `@gourmise/api`)
4. Integration tests (local Postgres via Docker)

### On every PR (planned)
5. E2E tests (Playwright, local Postgres via Docker)
6. Schema migration dry-run (Flyway against local Postgres)

### Nightly (planned)
1. Drift tests — real Playwright + Cortex + Postgres
2. Alert on fixture drift
