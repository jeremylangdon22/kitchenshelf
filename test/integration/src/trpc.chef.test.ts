import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { getDb } from '@gourmise/db'
import { makeUserCaller, makeProtectedCaller } from './trpc-caller'
import { provisionTestChef, teardownChef, teardownWaitlist } from './test-helpers'

const sql = getDb()
const TEST_CLERK_UID = 'test_clerk_uid_trpc_chef'
const TEST_EMAIL = 'trpc-chef@gourmise.test'

afterEach(async () => {
  await teardownChef(TEST_CLERK_UID)
  await teardownWaitlist(TEST_EMAIL)
})

describe('chef.provisionMe (userProcedure)', () => {
  it('returns unknown for an email not on the waitlist', async () => {
    const caller = makeUserCaller(TEST_CLERK_UID)
    const result = await caller.chef.provisionMe({
      emailAddress: TEST_EMAIL,
      firstName: 'Test',
      lastName: 'User',
    })
    expect(result).toEqual({ status: 'unknown' })
  })

  it('returns pending for an unapproved waitlist entry', async () => {
    await sql`
      INSERT INTO waitlist (email_address, first_name, last_name, created_at)
      VALUES (${TEST_EMAIL}, 'Test', 'User', NOW())
    `
    const caller = makeUserCaller(TEST_CLERK_UID)
    const result = await caller.chef.provisionMe({
      emailAddress: TEST_EMAIL,
      firstName: 'Test',
      lastName: 'User',
    })
    expect(result).toEqual({ status: 'pending' })
  })

  it('returns ok and provisions a chef for an approved waitlist entry', async () => {
    await sql`
      INSERT INTO waitlist (email_address, first_name, last_name, created_at, activated_at)
      VALUES (${TEST_EMAIL}, 'Test', 'User', NOW(), NOW())
    `
    const caller = makeUserCaller(TEST_CLERK_UID)
    const result = await caller.chef.provisionMe({
      emailAddress: TEST_EMAIL,
      firstName: 'Test',
      lastName: 'User',
    })
    expect(result).toEqual({ status: 'ok' })

    const rows = await sql`SELECT id FROM chef WHERE external_clerk_uid = ${TEST_CLERK_UID}`
    expect(rows).toHaveLength(1)
  })

  it('throws UNAUTHORIZED when called without a userId', async () => {
    const { makePublicCaller } = await import('./trpc-caller')
    const caller = makePublicCaller()
    await expect(
      caller.chef.provisionMe({ emailAddress: TEST_EMAIL, firstName: 'Test', lastName: 'User' })
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  })
})

describe('chef.getMe (protectedProcedure)', () => {
  let chef: Awaited<ReturnType<typeof provisionTestChef>>

  beforeEach(async () => {
    chef = await provisionTestChef(TEST_CLERK_UID, TEST_EMAIL)
  })

  it('returns the chef profile for the calling chef', async () => {
    const caller = makeProtectedCaller(chef)
    const result = await caller.chef.getMe()
    expect(result.email_address).toBe(TEST_EMAIL)
    expect(result.isAdmin).toBe(false)
  })
})

describe('chef.getSettings (protectedProcedure)', () => {
  let chef: Awaited<ReturnType<typeof provisionTestChef>>

  beforeEach(async () => {
    chef = await provisionTestChef(TEST_CLERK_UID, TEST_EMAIL)
  })

  it('returns seeded defaults after provisioning', async () => {
    const caller = makeProtectedCaller(chef)
    const result = await caller.chef.getSettings()
    expect(result.log_level).toBe('normal')
    expect(result.dominant_hand).toBe('right')
  })
})

describe('chef.updateMe (protectedProcedure)', () => {
  let chef: Awaited<ReturnType<typeof provisionTestChef>>

  beforeEach(async () => {
    chef = await provisionTestChef(TEST_CLERK_UID, TEST_EMAIL)
  })

  it('updates the chef handle and returns success', async () => {
    const caller = makeProtectedCaller(chef)
    const result = await caller.chef.updateMe({ handle: 'newhandle_trpc_test' })
    expect(result).toEqual({ success: true })

    const rows = await sql`SELECT handle FROM chef WHERE id = ${chef.id}`
    expect(rows[0].handle).toBe('newhandle_trpc_test')
  })

  it('throws CONFLICT for a duplicate handle', async () => {
    const OTHER_UID = 'test_clerk_uid_trpc_chef_conflict_tmp'
    await sql`DELETE FROM chef WHERE external_clerk_uid = ${OTHER_UID}`
    await sql`UPDATE chef SET handle = 'taken_handle_trpc' WHERE id = ${chef.id}`
    await sql`
      INSERT INTO chef (external_clerk_uid, external_uid, email_address, first_name, last_name, handle, joined_at)
      VALUES (${OTHER_UID}, gen_random_uuid()::text, 'other-trpc@gourmise.test', 'Other', 'User', 'taken_handle_trpc', NOW())
    `
    try {
      const caller = makeProtectedCaller(chef)
      await expect(
        caller.chef.updateMe({ handle: 'taken_handle_trpc' })
      ).rejects.toMatchObject({ code: 'CONFLICT' })
    } finally {
      await sql`DELETE FROM chef WHERE external_clerk_uid = ${OTHER_UID}`
    }
  })
})

async function getSeededItemIds(count: number): Promise<number[]> {
  const rows = await sql<Array<{ id: unknown }>>`
    SELECT id FROM item
    WHERE is_seeded = TRUE AND catalog_id IS NOT NULL
    LIMIT ${count}
  `
  return rows.map(r => Number(r.id))
}

describe('chef.setItemStaple (protectedProcedure)', () => {
  let chef: Awaited<ReturnType<typeof provisionTestChef>>

  beforeEach(async () => {
    chef = await provisionTestChef(TEST_CLERK_UID, TEST_EMAIL)
  })

  it('creates a pantry_item row with is_staple true', async () => {
    const [itemId] = await getSeededItemIds(1)
    const caller = makeProtectedCaller(chef)

    const result = await caller.chef.setItemStaple({ itemId, isStaple: true })
    expect(result).toEqual({ success: true })

    const rows = await sql`
      SELECT pi.is_staple FROM pantry_item pi
      JOIN pantry p ON p.id = pi.pantry_id
      WHERE p.chef_id = ${chef.id} AND pi.item_id = ${itemId}
    `
    expect(rows).toHaveLength(1)
    expect(rows[0].is_staple).toBe(true)
  })

  it('upserts to is_staple false when called with isStaple: false', async () => {
    const [itemId] = await getSeededItemIds(1)
    const caller = makeProtectedCaller(chef)

    await caller.chef.setItemStaple({ itemId, isStaple: true })
    await caller.chef.setItemStaple({ itemId, isStaple: false })

    const rows = await sql`
      SELECT pi.is_staple FROM pantry_item pi
      JOIN pantry p ON p.id = pi.pantry_id
      WHERE p.chef_id = ${chef.id} AND pi.item_id = ${itemId}
    `
    expect(rows[0].is_staple).toBe(false)
  })

  it('always writes an item_staple_set event for both set and unset', async () => {
    const [itemId] = await getSeededItemIds(1)
    const caller = makeProtectedCaller(chef)

    await caller.chef.setItemStaple({ itemId, isStaple: true })
    await caller.chef.setItemStaple({ itemId, isStaple: false })

    const events = await sql<Array<{ event_type: string; metadata: Record<string, unknown> }>>`
      SELECT event_type, metadata FROM chef_event
      WHERE chef_id = ${chef.id} AND event_type = 'item_staple_set'
      ORDER BY created_at
    `
    expect(events).toHaveLength(2)
    expect(events[0].metadata.is_staple).toBe(true)
    expect(events[1].metadata.is_staple).toBe(false)
  })

  it('listItems returns is_staple after setting it', async () => {
    const [itemId] = await getSeededItemIds(1)
    const caller = makeProtectedCaller(chef)

    await caller.chef.setItemStaple({ itemId, isStaple: true })

    const items = await caller.chef.listItems()
    const item = items.find(i => Number(i.id) === itemId)
    expect(item?.is_staple).toBe(true)
  })
})

describe('chef.setItemSuppression (protectedProcedure)', () => {
  let chef: Awaited<ReturnType<typeof provisionTestChef>>

  beforeEach(async () => {
    chef = await provisionTestChef(TEST_CLERK_UID, TEST_EMAIL)
  })

  it('creates a chef_item row with is_suppressed true', async () => {
    const [itemId] = await getSeededItemIds(1)
    const caller = makeProtectedCaller(chef)

    const result = await caller.chef.setItemSuppression({ itemId, suppress: true })
    expect(result).toEqual({ success: true })

    const rows = await sql`SELECT is_suppressed FROM chef_item WHERE chef_id = ${chef.id} AND item_id = ${itemId}`
    expect(rows).toHaveLength(1)
    expect(rows[0].is_suppressed).toBe(true)
  })

  it('upserts the row to is_suppressed false when called with suppress: false', async () => {
    const [itemId] = await getSeededItemIds(1)
    const caller = makeProtectedCaller(chef)

    await caller.chef.setItemSuppression({ itemId, suppress: true })
    await caller.chef.setItemSuppression({ itemId, suppress: false })

    const rows = await sql`SELECT is_suppressed FROM chef_item WHERE chef_id = ${chef.id} AND item_id = ${itemId}`
    expect(rows).toHaveLength(1)
    expect(rows[0].is_suppressed).toBe(false)
  })

  it('accepts a BigInt string item ID without coercion error', async () => {
    const [itemId] = await getSeededItemIds(1)
    const caller = makeProtectedCaller(chef)

    // Postgres returns BigInt IDs as strings; z.coerce.number() must accept them
    await expect(
      caller.chef.setItemSuppression({ itemId: String(itemId) as unknown as number, suppress: true })
    ).resolves.toEqual({ success: true })
  })

  it('writes an item_suppression_set event in verbose mode', async () => {
    const [itemId] = await getSeededItemIds(1)
    await sql`UPDATE chef_setting SET value = 'verbose' WHERE chef_id = ${chef.id} AND key = 'log_level'`
    const caller = makeProtectedCaller(chef)

    await caller.chef.setItemSuppression({ itemId, suppress: true })

    const events = await sql`
      SELECT event_type, metadata FROM chef_event
      WHERE chef_id = ${chef.id} AND event_type = 'item_suppression_set'
    `
    expect(events).toHaveLength(1)
    expect(events[0].metadata.suppressed).toBe(true)
  })

  it('does not write an event in normal mode', async () => {
    const [itemId] = await getSeededItemIds(1)
    const caller = makeProtectedCaller(chef)

    await caller.chef.setItemSuppression({ itemId, suppress: true })

    const events = await sql`
      SELECT id FROM chef_event WHERE chef_id = ${chef.id} AND event_type = 'item_suppression_set'
    `
    expect(events).toHaveLength(0)
  })
})

describe('chef.setItemSuppressionBulk (protectedProcedure)', () => {
  let chef: Awaited<ReturnType<typeof provisionTestChef>>

  beforeEach(async () => {
    chef = await provisionTestChef(TEST_CLERK_UID, TEST_EMAIL)
  })

  it('creates chef_item rows for all supplied items', async () => {
    const itemIds = await getSeededItemIds(3)
    const caller = makeProtectedCaller(chef)

    const result = await caller.chef.setItemSuppressionBulk({ itemIds, suppress: true })
    expect(result).toEqual({ success: true })

    const rows = await sql`
      SELECT item_id, is_suppressed FROM chef_item
      WHERE chef_id = ${chef.id} AND item_id = ANY(${itemIds}::bigint[])
    `
    expect(rows).toHaveLength(3)
    expect(rows.every(r => r.is_suppressed === true)).toBe(true)
  })

  it('bulk-updates existing rows to is_suppressed false', async () => {
    const itemIds = await getSeededItemIds(2)
    const caller = makeProtectedCaller(chef)

    await caller.chef.setItemSuppressionBulk({ itemIds, suppress: true })
    await caller.chef.setItemSuppressionBulk({ itemIds, suppress: false })

    const rows = await sql`
      SELECT is_suppressed FROM chef_item
      WHERE chef_id = ${chef.id} AND item_id = ANY(${itemIds}::bigint[])
    `
    expect(rows).toHaveLength(2)
    expect(rows.every(r => r.is_suppressed === false)).toBe(true)
  })

  it('accepts BigInt string item IDs without coercion error', async () => {
    const itemIds = await getSeededItemIds(2)
    const caller = makeProtectedCaller(chef)

    // Postgres returns BigInt IDs as strings; z.coerce.number() must accept them
    await expect(
      caller.chef.setItemSuppressionBulk({ itemIds: itemIds.map(String) as unknown as number[], suppress: true })
    ).resolves.toEqual({ success: true })
  })
})

describe('chef.setItemLow (protectedProcedure)', () => {
  let chef: Awaited<ReturnType<typeof provisionTestChef>>

  beforeEach(async () => {
    chef = await provisionTestChef(TEST_CLERK_UID, TEST_EMAIL)
  })

  it('creates a pantry_item row with low_level set', async () => {
    const [itemId] = await getSeededItemIds(1)
    const caller = makeProtectedCaller(chef)

    const result = await caller.chef.setItemLow({ itemId, lowLevel: 'low' })
    expect(result).toEqual({ success: true })

    const rows = await sql`
      SELECT pi.low_level FROM pantry_item pi
      JOIN pantry p ON p.id = pi.pantry_id
      WHERE p.chef_id = ${chef.id} AND pi.item_id = ${itemId}
    `
    expect(rows).toHaveLength(1)
    expect(rows[0].low_level).toBe('low')
  })

  it('upserts the row to stocked (null) when called with lowLevel: stocked', async () => {
    const [itemId] = await getSeededItemIds(1)
    const caller = makeProtectedCaller(chef)

    await caller.chef.setItemLow({ itemId, lowLevel: 'low' })
    await caller.chef.setItemLow({ itemId, lowLevel: 'stocked' })

    const rows = await sql`
      SELECT pi.low_level FROM pantry_item pi
      JOIN pantry p ON p.id = pi.pantry_id
      WHERE p.chef_id = ${chef.id} AND pi.item_id = ${itemId}
    `
    expect(rows).toHaveLength(1)
    expect(rows[0].low_level).toBeNull()
  })

  it('listItems returns low_level after setting it', async () => {
    const [itemId] = await getSeededItemIds(1)
    const caller = makeProtectedCaller(chef)

    await caller.chef.setItemLow({ itemId, lowLevel: 'out' })

    const items = await caller.chef.listItems()
    const item = items.find(i => Number(i.id) === itemId)
    expect(item?.low_level).toBe('out')
  })
})
