import { describe, it, expect, afterEach } from 'vitest'
import { getDb, ensureChefProvisioned } from '@gourmise/db'

// Uses local postgres — DATABASE_URL must be set in environment
const sql = getDb()

const TEST_CLERK_UID = 'test_clerk_uid_integration'
const TEST_EMAIL = 'integration-test@gourmise.test'

afterEach(async () => {
  // Clean up in dependency order
  const chef = await sql`SELECT id FROM chef WHERE external_clerk_uid = ${TEST_CLERK_UID}`
  if (chef.length > 0) {
    const chefId = chef[0].id
    await sql`DELETE FROM chef_event WHERE chef_id = ${chefId}`
    await sql`DELETE FROM chef_setting WHERE chef_id = ${chefId}`
    const pantries = await sql`SELECT id FROM pantry WHERE chef_id = ${chefId}`
    for (const pantry of pantries) {
      await sql`DELETE FROM shop WHERE pantry_id = ${pantry.id}`
    }
    await sql`DELETE FROM pantry WHERE chef_id = ${chefId}`
    await sql`DELETE FROM chef WHERE id = ${chefId}`
  }
  await sql`DELETE FROM public.waitlist WHERE email_address = ${TEST_EMAIL}`
})

describe('ensureChefProvisioned', () => {
  it('returns unknown when user is not on the waitlist', async () => {
    const result = await ensureChefProvisioned(sql, TEST_CLERK_UID, TEST_EMAIL, 'Test', 'User')
    expect(result).toEqual({ status: 'unknown' })
  })

  it('returns pending when user is on the waitlist but not approved', async () => {
    await sql`
      INSERT INTO public.waitlist (email_address, first_name, last_name, created_at)
      VALUES (${TEST_EMAIL}, 'Test', 'User', NOW())
    `
    const result = await ensureChefProvisioned(sql, TEST_CLERK_UID, TEST_EMAIL, 'Test', 'User')
    expect(result).toEqual({ status: 'pending' })
  })

  it('creates chef, pantry, and grocery and returns ok for an approved user', async () => {
    await sql`
      INSERT INTO public.waitlist (email_address, first_name, last_name, created_at, activated_at)
      VALUES (${TEST_EMAIL}, 'Test', 'User', NOW(), NOW())
    `

    const result = await ensureChefProvisioned(sql, TEST_CLERK_UID, TEST_EMAIL, 'Test', 'User')
    expect(result).toEqual({ status: 'ok' })

    const chef = await sql`SELECT * FROM chef WHERE external_clerk_uid = ${TEST_CLERK_UID}`
    expect(chef).toHaveLength(1)
    expect(chef[0].email_address).toBe(TEST_EMAIL)
    expect(chef[0].handle).toBe('Chef Test')

    const pantry = await sql`SELECT * FROM pantry WHERE chef_id = ${chef[0].id}`
    expect(pantry).toHaveLength(1)
    expect(pantry[0].name).toBe('Home')
    expect(pantry[0].is_default).toBe(true)

    const grocery = await sql`SELECT * FROM shop WHERE chef_id = ${chef[0].id}`
    expect(grocery).toHaveLength(1)
    expect(grocery[0].name).toBe('My Grocery List')
  })

  it('returns ok without creating duplicates when chef already exists', async () => {
    await sql`
      INSERT INTO public.waitlist (email_address, first_name, last_name, created_at, activated_at)
      VALUES (${TEST_EMAIL}, 'Test', 'User', NOW(), NOW())
    `
    // First call provisions the chef
    await ensureChefProvisioned(sql, TEST_CLERK_UID, TEST_EMAIL, 'Test', 'User')

    // Second call should not create a second chef
    const result = await ensureChefProvisioned(sql, TEST_CLERK_UID, TEST_EMAIL, 'Test', 'User')
    expect(result).toEqual({ status: 'ok' })

    const chefs = await sql`SELECT id FROM chef WHERE external_clerk_uid = ${TEST_CLERK_UID}`
    expect(chefs).toHaveLength(1)
  })
})
