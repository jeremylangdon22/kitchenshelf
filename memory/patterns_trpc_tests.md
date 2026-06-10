---
title: tRPC Integration Test Patterns
updated: 2026-04-16
---

# tRPC Integration Test Patterns

Integration tests for the tRPC layer live in `test/integration/src/` alongside the DB-layer tests, using the same Vitest runner and `DATABASE_URL`. Tests use `appRouter.createCaller(ctx)` to invoke procedures directly against a real Postgres database, bypassing the HTTP layer entirely. Each test file provisions a real chef row in `beforeEach` and tears it down in `afterEach`.

## Caller setup

Use `appRouter.createCaller(ctx)` — **not** `createCallerFactory` from `@trpc/server`. The `createCallerFactory` API requires the same tRPC instance that created the router; importing it from a separate `@trpc/server` installation (e.g. the integration package's own copy) causes a silent mismatch where the caller object has no router keys.

```ts
// test/integration/src/trpc-caller.ts
import { appRouter } from '@gourmise/api'
import type { Context } from '@gourmise/api'

export function makePublicCaller() {
  return appRouter.createCaller({ userId: null, chef: null })
}
export function makeUserCaller(userId: string) {
  return appRouter.createCaller({ userId, chef: null })
}
export function makeProtectedCaller(chef: NonNullable<Context['chef']>) {
  return appRouter.createCaller({ userId: chef.externalUid, chef })
}
export function makeAdminCaller(chef: NonNullable<Context['chef']>) {
  return appRouter.createCaller({ userId: chef.externalUid, chef })
}
```

## Auth tier contexts

| Tier | Context | DB setup needed |
|------|---------|----------------|
| `publicProcedure` | `{ userId: null, chef: null }` | None |
| `userProcedure` | `{ userId: clerkUid, chef: null }` | None |
| `protectedProcedure` | `{ userId: chef.externalUid, chef }` | Real chef row — use `provisionTestChef()` |
| `adminProcedure` | same as protected + `is_admin = TRUE` | Real chef row + `UPDATE chef SET is_admin = TRUE` |

The `chef` object passed to `makeProtectedCaller` must use the same column aliases as `createTRPCContext` in `app/api/src/trpc.ts` — camelCase (`externalUid`, `firstName`, `emailAddress`, `isAdmin`). `provisionTestChef()` in `test-helpers.ts` queries with these aliases so the shape is guaranteed compatible.

## Test setup / teardown pattern

```ts
const TEST_CLERK_UID = 'test_clerk_uid_trpc_<router>'  // unique per file
const TEST_EMAIL = 'trpc-<router>@gourmise.test'

let chef: Awaited<ReturnType<typeof provisionTestChef>>

beforeEach(async () => {
  chef = await provisionTestChef(TEST_CLERK_UID, TEST_EMAIL)
})

afterEach(async () => {
  await teardownChef(TEST_CLERK_UID)
  await teardownWaitlist(TEST_EMAIL)
})
```

Use a **unique `TEST_CLERK_UID`** per file — Vitest runs files concurrently and shared constants cause data collisions.

For admin tests, elevate after provisioning:
```ts
await sql`UPDATE chef SET is_admin = TRUE WHERE id = ${chef.id}`
adminChef = { ...chef, isAdmin: true }
```

## Adding new tRPC tests

When building a new feature (e.g. pantry, grocery), add a `trpc.<router>.test.ts` file in `test/integration/src/`. Import `makeProtectedCaller` and the shared helpers — no new infra needed.

## Key files

| File | Role |
|------|------|
| `test/integration/src/trpc-caller.ts` | Caller factory helpers for each auth tier |
| `test/integration/src/test-helpers.ts` | `provisionTestChef`, `teardownChef`, `teardownWaitlist` |
| `test/integration/src/trpc.chef.test.ts` | Chef router — provisionMe, getMe, updateMe, auth guards |
| `test/integration/src/trpc.recipe.test.ts` | Recipe router — list, get |
| `test/integration/src/trpc.reference.test.ts` | Reference router — list |
| `test/integration/src/trpc.admin.test.ts` | Admin router — checkAccess, listWaitlist, getChef, FORBIDDEN guard |
| `app/api/src/trpc.ts` | Context type + procedure tiers — source of truth for `Chef` shape |
