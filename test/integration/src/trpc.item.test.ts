import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { getDb } from '@gourmise/db'
import { makeProtectedCaller } from './trpc-caller'
import { provisionTestChef, teardownChef, teardownWaitlist } from './test-helpers'

const sql = getDb()
const TEST_CLERK_UID = 'test_clerk_uid_trpc_item'
const TEST_EMAIL = 'trpc-item@gourmise.test'

let chef: Awaited<ReturnType<typeof provisionTestChef>>

beforeEach(async () => {
  chef = await provisionTestChef(TEST_CLERK_UID, TEST_EMAIL)
})

afterEach(async () => {
  await teardownChef(TEST_CLERK_UID)
  await teardownWaitlist(TEST_EMAIL)
})

async function getSeededCatalogId(): Promise<number> {
  const rows = await sql<Array<{ id: unknown }>>`
    SELECT id FROM catalog WHERE parent_id IS NOT NULL LIMIT 1
  `
  return Number(rows[0].id)
}

describe('chef.deleteItem — conflict and cleanup', () => {
  it('returns conflict recipes when item is used in an active recipe', async () => {
    const catalogId = await getSeededCatalogId()
    const caller = makeProtectedCaller(chef)
    const item = await caller.chef.createItem({ name: 'Test Delete Conflict Item', catalogId })
    const recipe = await caller.recipe.create({ title: 'Conflict Recipe' })
    await sql`
      INSERT INTO core.recipe_item (recipe_id, kind, name, item_id, position)
      VALUES (
        (SELECT id FROM core.recipe WHERE external_uid = ${recipe.externalUid}),
        'ingredient', 'test ingredient', ${item.id}, 1
      )
    `
    const result = await caller.chef.deleteItem({ id: item.id })
    expect(result.deleted).toBe(false)
    expect(result.recipes).toHaveLength(1)
    expect(result.recipes[0].title).toBe('Conflict Recipe')
    expect(result.recipes[0].external_uid).toBe(recipe.externalUid)
    const [itemRow] = await sql<[{ id: number }?]>`SELECT id FROM core.item WHERE id = ${item.id}`
    expect(itemRow).toBeDefined()
  })

  it('nulls out item_id in soft-deleted recipe refs and deletes the item', async () => {
    const catalogId = await getSeededCatalogId()
    const caller = makeProtectedCaller(chef)
    const item = await caller.chef.createItem({ name: 'Test Delete SoftRef Item', catalogId })
    const recipe = await caller.recipe.create({ title: 'Soft Deleted Recipe' })
    const [{ id: recipeItemId }] = await sql<[{ id: number }]>`
      INSERT INTO core.recipe_item (recipe_id, kind, name, item_id, position)
      VALUES (
        (SELECT id FROM core.recipe WHERE external_uid = ${recipe.externalUid}),
        'ingredient', 'test ingredient', ${item.id}, 1
      )
      RETURNING id
    `
    await sql`UPDATE core.recipe SET is_deleted = TRUE WHERE external_uid = ${recipe.externalUid}`

    const result = await caller.chef.deleteItem({ id: item.id })
    expect(result.deleted).toBe(true)

    const [riRow] = await sql<[{ item_id: number | null }]>`SELECT item_id FROM core.recipe_item WHERE id = ${recipeItemId}`
    expect(riRow.item_id).toBeNull()
    const [itemRow] = await sql<[{ id: number }?]>`SELECT id FROM core.item WHERE id = ${item.id}`
    expect(itemRow).toBeUndefined()
  })

  it('deletes item cleanly when there are no recipe_item references', async () => {
    const catalogId = await getSeededCatalogId()
    const caller = makeProtectedCaller(chef)
    const item = await caller.chef.createItem({ name: 'Test Delete Clean Item', catalogId })
    const result = await caller.chef.deleteItem({ id: item.id })
    expect(result).toMatchObject({ deleted: true })
    const [itemRow] = await sql<[{ id: number }?]>`SELECT id FROM core.item WHERE id = ${item.id}`
    expect(itemRow).toBeUndefined()
  })
})

describe('chef.createItem / updateItem / deleteItem', () => {
  it('roundtrips the DB id through update and delete without coercion errors', async () => {
    const catalogId = await getSeededCatalogId()
    const caller = makeProtectedCaller(chef)

    const created = await caller.chef.createItem({ name: 'Test Ginger', catalogId })
    expect(created.id).toBeDefined()

    // id returned from DB may be a BigInt string — z.coerce.number() must accept it
    await expect(
      caller.chef.updateItem({ id: created.id, name: 'Test Ginger Updated' })
    ).resolves.toEqual({ success: true })

    await expect(
      caller.chef.deleteItem({ id: created.id })
    ).resolves.toMatchObject({ deleted: true })
  })

  it('throws NOT_FOUND when updating an item owned by a different chef', async () => {
    const catalogId = await getSeededCatalogId()
    const OTHER_UID = 'test_clerk_uid_trpc_item_other'
    const OTHER_EMAIL = 'trpc-item-other@gourmise.test'
    const otherChef = await provisionTestChef(OTHER_UID, OTHER_EMAIL)
    try {
      const created = await makeProtectedCaller(otherChef).chef.createItem({ name: 'Other item', catalogId })
      await expect(
        makeProtectedCaller(chef).chef.updateItem({ id: created.id, name: 'Hijacked' })
      ).rejects.toMatchObject({ code: 'NOT_FOUND' })
    } finally {
      await teardownChef(OTHER_UID)
      await teardownWaitlist(OTHER_EMAIL)
    }
  })

  it('throws NOT_FOUND when deleting an item owned by a different chef', async () => {
    const catalogId = await getSeededCatalogId()
    const OTHER_UID = 'test_clerk_uid_trpc_item_other2'
    const OTHER_EMAIL = 'trpc-item-other2@gourmise.test'
    const otherChef = await provisionTestChef(OTHER_UID, OTHER_EMAIL)
    try {
      const created = await makeProtectedCaller(otherChef).chef.createItem({ name: 'Other item', catalogId })
      await expect(
        makeProtectedCaller(chef).chef.deleteItem({ id: created.id })
      ).rejects.toMatchObject({ code: 'NOT_FOUND' })
    } finally {
      await teardownChef(OTHER_UID)
      await teardownWaitlist(OTHER_EMAIL)
    }
  })
})
