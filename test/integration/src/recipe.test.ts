import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { getDb, generateExternalUid, ensureChefProvisioned } from '@gourmise/db'

// Uses local postgres — DATABASE_URL must be set in environment
const sql = getDb()

const TEST_CLERK_UID = 'test_clerk_uid_recipe'
const TEST_EMAIL = 'recipe-integration-test@gourmise.test'

let chefId: number
let recipeId: number

beforeEach(async () => {
  await sql`
    INSERT INTO public.waitlist (email_address, first_name, last_name, created_at, activated_at)
    VALUES (${TEST_EMAIL}, 'Test', 'Chef', NOW(), NOW())
  `
  await ensureChefProvisioned(sql, TEST_CLERK_UID, TEST_EMAIL, 'Test', 'Chef')
  const [chef] = await sql`SELECT id FROM chef WHERE external_clerk_uid = ${TEST_CLERK_UID}`
  chefId = chef.id

  const [recipe] = await sql`
    INSERT INTO recipe (chef_id, external_uid, title, status)
    VALUES (${chefId}, ${generateExternalUid()}, 'Test Recipe', 'draft')
    RETURNING id
  `
  recipeId = recipe.id
})

afterEach(async () => {
  await sql`DELETE FROM recipe_step WHERE recipe_id = ${recipeId}`
  await sql`DELETE FROM recipe_item WHERE recipe_id = ${recipeId}`
  await sql`DELETE FROM recipe WHERE id = ${recipeId}`
  const chefs = await sql`SELECT id FROM chef WHERE external_clerk_uid = ${TEST_CLERK_UID}`
  if (chefs.length > 0) {
    const cid = chefs[0].id
    await sql`DELETE FROM chef_event WHERE chef_id = ${cid}`
    await sql`DELETE FROM chef_setting WHERE chef_id = ${cid}`
    const pantries = await sql`SELECT id FROM pantry WHERE chef_id = ${cid}`
    for (const p of pantries) {
      await sql`DELETE FROM shop WHERE pantry_id = ${p.id}`
    }
    await sql`DELETE FROM pantry WHERE chef_id = ${cid}`
    await sql`DELETE FROM chef WHERE id = ${cid}`
  }
  await sql`DELETE FROM public.waitlist WHERE email_address = ${TEST_EMAIL}`
})

describe('step operations', () => {
  it('inserts a step and fires search trigger without error', async () => {
    const [step] = await sql`
      INSERT INTO recipe_step (recipe_id, instruction, position)
      VALUES (${recipeId}, 'Chop the onion', 0)
      RETURNING id
    `
    expect(step.id).toBeDefined()

    // Verify the trigger ran and updated search_vector
    const [recipe] = await sql`SELECT search_vector FROM recipe WHERE id = ${recipeId}`
    expect(recipe.search_vector).not.toBeNull()
  })

  it('inserts a step section', async () => {
    const [step] = await sql`
      INSERT INTO recipe_step (recipe_id, instruction, kind, position)
      VALUES (${recipeId}, 'Prep Work', 'section', 0)
      RETURNING id, kind
    `
    expect(step.id).toBeDefined()
    expect(step.kind).toBe('section')
  })

  it('updates a step and fires search trigger without error', async () => {
    const [step] = await sql`
      INSERT INTO recipe_step (recipe_id, instruction, position)
      VALUES (${recipeId}, 'Original', 0)
      RETURNING id
    `
    await sql`UPDATE recipe_step SET instruction = 'Updated' WHERE id = ${step.id}`
    const [updated] = await sql`SELECT instruction FROM recipe_step WHERE id = ${step.id}`
    expect(updated.instruction).toBe('Updated')
  })

  it('deletes a step and fires search trigger without error', async () => {
    const [step] = await sql`
      INSERT INTO recipe_step (recipe_id, instruction, position)
      VALUES (${recipeId}, 'To delete', 0)
      RETURNING id
    `
    await sql`DELETE FROM recipe_step WHERE id = ${step.id}`
    const remaining = await sql`SELECT id FROM recipe_step WHERE id = ${step.id}`
    expect(remaining).toHaveLength(0)
  })
})
