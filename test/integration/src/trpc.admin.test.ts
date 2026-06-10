import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { getDb } from '@gourmise/db'
import { makeProtectedCaller, makeAdminCaller } from './trpc-caller'
import { provisionTestChef, teardownChef, teardownWaitlist } from './test-helpers'

vi.mock('@gourmise/api/src/lib/clerk', () => ({
  addToClerkAllowlist: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('@gourmise/api/src/lib/email', () => ({
  sendInviteEmail: vi.fn().mockResolvedValue(undefined),
}))

import { addToClerkAllowlist } from '@gourmise/api/src/lib/clerk'
import { sendInviteEmail } from '@gourmise/api/src/lib/email'

const sql = getDb()
const TEST_CLERK_UID = 'test_clerk_uid_trpc_admin'
const TEST_EMAIL = 'trpc-admin@gourmise.test'
const TARGET_CLERK_UID = 'test_clerk_uid_trpc_admin_target'
const TARGET_EMAIL = 'trpc-admin-target@gourmise.test'

let chef: Awaited<ReturnType<typeof provisionTestChef>>
let adminChef: Awaited<ReturnType<typeof provisionTestChef>>
let targetChef: Awaited<ReturnType<typeof provisionTestChef>>

beforeEach(async () => {
  chef = await provisionTestChef(TEST_CLERK_UID, TEST_EMAIL)
  await sql`UPDATE chef SET is_admin = TRUE WHERE id = ${chef.id}`
  adminChef = { ...chef, isAdmin: true }
  targetChef = await provisionTestChef(TARGET_CLERK_UID, TARGET_EMAIL)
})

afterEach(async () => {
  await teardownChef(TEST_CLERK_UID)
  await teardownWaitlist(TEST_EMAIL)
  await teardownChef(TARGET_CLERK_UID)
  await teardownWaitlist(TARGET_EMAIL)
})

describe('admin.checkAccess (adminProcedure)', () => {
  it('returns { ok: true } for an admin chef', async () => {
    const caller = makeAdminCaller(adminChef)
    const result = await caller.admin.checkAccess()
    expect(result).toEqual({ ok: true })
  })

  it('throws FORBIDDEN for a non-admin chef', async () => {
    const nonAdminChef = { ...chef, isAdmin: false }
    const caller = makeProtectedCaller(nonAdminChef)
    await expect(caller.admin.checkAccess()).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})

describe('admin.listWaitlist (adminProcedure)', () => {
  it('returns an array (includes the test waitlist entry)', async () => {
    const caller = makeAdminCaller(adminChef)
    const result = await caller.admin.listWaitlist()
    expect(Array.isArray(result)).toBe(true)
    const match = result.find((r) => r.email_address === TEST_EMAIL)
    expect(match).toBeDefined()
  })
})

describe('admin.getChef (adminProcedure)', () => {
  it('returns the chef by externalUid', async () => {
    const caller = makeAdminCaller(adminChef)
    const result = await caller.admin.getChef({ externalUid: adminChef.externalUid })
    expect(result.email_address).toBe(TEST_EMAIL)
  })

  it('throws NOT_FOUND for an unknown externalUid', async () => {
    const caller = makeAdminCaller(adminChef)
    await expect(
      caller.admin.getChef({ externalUid: 'nonexistent-uid' })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})

describe('admin.setChefSetting (adminProcedure)', () => {
  it('sets a chef setting and returns success', async () => {
    const caller = makeAdminCaller(adminChef)
    const result = await caller.admin.setChefSetting({
      externalUid: targetChef.externalUid, key: 'log_level', value: 'verbose',
    })
    expect(result).toEqual({ success: true })

    const rows = await sql`
      SELECT value FROM chef_setting WHERE chef_id = ${targetChef.id} AND key = 'log_level'
    `
    expect(rows[0].value).toBe('verbose')
  })

  it('updates the setting when called again', async () => {
    const caller = makeAdminCaller(adminChef)
    await caller.admin.setChefSetting({ externalUid: targetChef.externalUid, key: 'log_level', value: 'verbose' })
    await caller.admin.setChefSetting({ externalUid: targetChef.externalUid, key: 'log_level', value: 'normal' })

    const rows = await sql`
      SELECT value FROM chef_setting WHERE chef_id = ${targetChef.id} AND key = 'log_level'
    `
    expect(rows[0].value).toBe('normal')
  })

  it('throws NOT_FOUND for an unknown chef', async () => {
    const caller = makeAdminCaller(adminChef)
    await expect(
      caller.admin.setChefSetting({ externalUid: 'nonexistent-uid', key: 'log_level', value: 'verbose' })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('writes a chef_setting_set event with actor: admin', async () => {
    const caller = makeAdminCaller(adminChef)
    await caller.admin.setChefSetting({ externalUid: targetChef.externalUid, key: 'log_level', value: 'verbose' })

    const events = await sql<Array<{ event_type: string; metadata: Record<string, unknown> }>>`
      SELECT event_type, metadata FROM chef_event
      WHERE chef_id = ${targetChef.id} AND event_type = 'chef_setting_set'
    `
    expect(events).toHaveLength(1)
    expect(events[0].metadata.key).toBe('log_level')
    expect(events[0].metadata.value).toBe('verbose')
    expect(events[0].metadata.actor).toBe('admin')
    expect(events[0].metadata.admin_handle).toBe(adminChef.handle)
  })
})

describe('admin.setItemSuppression (adminProcedure)', () => {
  async function getSeededItemId(): Promise<number> {
    const rows = await sql<Array<{ id: unknown }>>`
      SELECT id FROM item WHERE is_seeded = TRUE AND catalog_id IS NOT NULL LIMIT 1
    `
    return Number(rows[0].id)
  }

  it('sets suppression and always writes an event with actor: admin', async () => {
    const itemId = await getSeededItemId()
    const caller = makeAdminCaller(adminChef)

    const result = await caller.admin.setItemSuppression({
      chefExternalUid: targetChef.externalUid, itemId, suppress: true,
    })
    expect(result).toEqual({ success: true })

    const events = await sql<Array<{ event_type: string; metadata: Record<string, unknown> }>>`
      SELECT event_type, metadata FROM chef_event
      WHERE chef_id = ${targetChef.id} AND event_type = 'item_suppression_set'
    `
    expect(events).toHaveLength(1)
    expect(events[0].metadata.suppressed).toBe(true)
    expect(events[0].metadata.actor).toBe('admin')
  })

  it('writes event even when target chef log_level is normal', async () => {
    const itemId = await getSeededItemId()
    const caller = makeAdminCaller(adminChef)

    await caller.admin.setItemSuppression({
      chefExternalUid: targetChef.externalUid, itemId, suppress: false,
    })

    const events = await sql`
      SELECT id FROM chef_event WHERE chef_id = ${targetChef.id} AND event_type = 'item_suppression_set'
    `
    expect(events).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// Waitlist activation mutations
// ---------------------------------------------------------------------------

const PENDING_EMAIL = 'trpc-admin-pending@gourmise.test'

async function insertPendingWaitlistEntry() {
  await sql`
    INSERT INTO waitlist (email_address, first_name, last_name)
    VALUES (${PENDING_EMAIL}, 'Pending', 'User')
    ON CONFLICT (email_address) DO NOTHING
  `
  const rows = await sql<Array<{ id: number }>>`
    SELECT id FROM waitlist WHERE email_address = ${PENDING_EMAIL}
  `
  return rows[0].id
}

describe('admin.activateWaitlist (adminProcedure)', () => {
  let pendingId: number

  beforeEach(async () => {
    pendingId = await insertPendingWaitlistEntry()
    vi.clearAllMocks()
  })

  afterEach(async () => {
    await teardownWaitlist(PENDING_EMAIL)
  })

  it('sets activated_at and returns success', async () => {
    const caller = makeAdminCaller(adminChef)
    const result = await caller.admin.activateWaitlist({ waitlistId: pendingId })
    expect(result).toEqual({ success: true })

    const rows = await sql<Array<{ activated_at: string | null }>>`
      SELECT activated_at FROM waitlist WHERE id = ${pendingId}
    `
    expect(rows[0].activated_at).not.toBeNull()
  })

  it('throws NOT_FOUND for an unknown waitlistId', async () => {
    const caller = makeAdminCaller(adminChef)
    await expect(
      caller.admin.activateWaitlist({ waitlistId: 999999999 })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('throws BAD_REQUEST if already activated', async () => {
    const caller = makeAdminCaller(adminChef)
    await caller.admin.activateWaitlist({ waitlistId: pendingId })
    await expect(
      caller.admin.activateWaitlist({ waitlistId: pendingId })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' })
  })
})

describe('admin.addToClerkAllowlist (adminProcedure)', () => {
  let pendingId: number

  beforeEach(async () => {
    pendingId = await insertPendingWaitlistEntry()
    vi.clearAllMocks()
  })

  afterEach(async () => {
    await teardownWaitlist(PENDING_EMAIL)
  })

  it('calls Clerk, sets allowlisted_at, and returns success', async () => {
    // Activate first
    await sql`UPDATE waitlist SET activated_at = NOW() WHERE id = ${pendingId}`

    const caller = makeAdminCaller(adminChef)
    const result = await caller.admin.addToClerkAllowlist({ waitlistId: pendingId })
    expect(result).toEqual({ success: true })

    expect(vi.mocked(addToClerkAllowlist)).toHaveBeenCalledWith(PENDING_EMAIL)

    const rows = await sql<Array<{ allowlisted_at: string | null }>>`
      SELECT allowlisted_at FROM waitlist WHERE id = ${pendingId}
    `
    expect(rows[0].allowlisted_at).not.toBeNull()
  })

  it('throws NOT_FOUND for an unknown waitlistId', async () => {
    const caller = makeAdminCaller(adminChef)
    await expect(
      caller.admin.addToClerkAllowlist({ waitlistId: 999999999 })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('throws BAD_REQUEST if not yet activated', async () => {
    const caller = makeAdminCaller(adminChef)
    await expect(
      caller.admin.addToClerkAllowlist({ waitlistId: pendingId })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    expect(vi.mocked(addToClerkAllowlist)).not.toHaveBeenCalled()
  })

  it('throws BAD_REQUEST if already allowlisted', async () => {
    await sql`UPDATE waitlist SET activated_at = NOW(), allowlisted_at = NOW() WHERE id = ${pendingId}`
    const caller = makeAdminCaller(adminChef)
    await expect(
      caller.admin.addToClerkAllowlist({ waitlistId: pendingId })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    expect(vi.mocked(addToClerkAllowlist)).not.toHaveBeenCalled()
  })
})

describe('admin.sendWaitlistInvite (adminProcedure)', () => {
  let pendingId: number

  beforeEach(async () => {
    pendingId = await insertPendingWaitlistEntry()
    vi.clearAllMocks()
  })

  afterEach(async () => {
    await teardownWaitlist(PENDING_EMAIL)
  })

  it('sends email, sets invite_sent_at, and returns success', async () => {
    await sql`UPDATE waitlist SET activated_at = NOW() WHERE id = ${pendingId}`

    const caller = makeAdminCaller(adminChef)
    const result = await caller.admin.sendWaitlistInvite({ waitlistId: pendingId })
    expect(result).toEqual({ success: true })

    expect(vi.mocked(sendInviteEmail)).toHaveBeenCalledWith('Pending', PENDING_EMAIL)

    const rows = await sql<Array<{ invite_sent_at: string | null }>>`
      SELECT invite_sent_at FROM waitlist WHERE id = ${pendingId}
    `
    expect(rows[0].invite_sent_at).not.toBeNull()
  })

  it('throws NOT_FOUND for an unknown waitlistId', async () => {
    const caller = makeAdminCaller(adminChef)
    await expect(
      caller.admin.sendWaitlistInvite({ waitlistId: 999999999 })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('throws BAD_REQUEST if not yet activated', async () => {
    const caller = makeAdminCaller(adminChef)
    await expect(
      caller.admin.sendWaitlistInvite({ waitlistId: pendingId })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    expect(vi.mocked(sendInviteEmail)).not.toHaveBeenCalled()
  })

  it('throws BAD_REQUEST if invite already sent', async () => {
    await sql`UPDATE waitlist SET activated_at = NOW(), invite_sent_at = NOW() WHERE id = ${pendingId}`
    const caller = makeAdminCaller(adminChef)
    await expect(
      caller.admin.sendWaitlistInvite({ waitlistId: pendingId })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    expect(vi.mocked(sendInviteEmail)).not.toHaveBeenCalled()
  })
})
