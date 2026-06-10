import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeProtectedCaller } from './trpc-caller'
import { provisionTestChef, teardownChef, teardownWaitlist } from './test-helpers'
import { getDb } from '@gourmise/db'

const PDF_FIXTURE = readFileSync(
  join(__dirname, '../../../lib/ingest/test/fixtures/reference/pdf/lemon-pepper-grilled-chicken-wprm.pdf')
)

const sql = getDb()

const TEST_CLERK_UID = 'test_clerk_uid_trpc_recipe'
const TEST_EMAIL = 'trpc-recipe@gourmise.test'

let chef: Awaited<ReturnType<typeof provisionTestChef>>

beforeEach(async () => {
  chef = await provisionTestChef(TEST_CLERK_UID, TEST_EMAIL)
})

afterEach(async () => {
  await teardownChef(TEST_CLERK_UID)
  await teardownWaitlist(TEST_EMAIL)
})

describe('recipe.list (protectedProcedure)', () => {
  it('returns an empty array for a new chef with no recipes', async () => {
    const caller = makeProtectedCaller(chef)
    const result = await caller.recipe.list()
    expect(result).toEqual([])
  })
})

describe('recipe.get (protectedProcedure)', () => {
  it('throws NOT_FOUND for a non-existent recipe uid', async () => {
    const caller = makeProtectedCaller(chef)
    await expect(
      caller.recipe.get({ externalUid: 'nonexistent-uid' })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})

describe('recipe.importFromReference (protectedProcedure)', () => {
  it('populates recipe_reference and surfaces sources via getRecipe', async () => {
    const caller = makeProtectedCaller(chef)

    const { externalUid: recipeUid } = await caller.recipe.create({ title: 'Import Test' })
    const { externalUid: refUid } = await caller.reference.create({
      sourceUrl: 'https://example.com/lemon-chicken?ref=test',
      title: 'Lemon Pepper Chicken',
    })

    // Patch pdf_data so the mutation uses extraction instead of a live fetch
    await sql`
      UPDATE core.reference SET pdf_data = ${sql.unsafe(`'\\x${PDF_FIXTURE.toString('hex')}'::bytea`)}
      WHERE external_uid = ${refUid} AND chef_id = ${chef.id}
    `

    await caller.recipe.importFromReference({ recipeExternalUid: recipeUid, referenceExternalUid: refUid })

    const recipe = await caller.recipe.get({ externalUid: recipeUid })
    expect(recipe.sources).toHaveLength(1)
    expect(recipe.sources[0].title).toBe('Lemon Pepper Chicken')
    expect(recipe.sources[0].url).toBe('https://example.com/lemon-chicken')
    expect(recipe.sources[0].source_url).toBe('https://example.com/lemon-chicken?ref=test')
  })

  it('is idempotent — calling importFromReference twice does not duplicate recipe_reference', async () => {
    const caller = makeProtectedCaller(chef)

    const { externalUid: recipeUid } = await caller.recipe.create({ title: 'Idempotent Test' })
    const { externalUid: refUid } = await caller.reference.create({
      sourceUrl: 'https://example.com/lemon-chicken-idempotent',
      title: 'Lemon Pepper Chicken',
    })

    await sql`
      UPDATE core.reference SET pdf_data = ${sql.unsafe(`'\\x${PDF_FIXTURE.toString('hex')}'::bytea`)}
      WHERE external_uid = ${refUid} AND chef_id = ${chef.id}
    `

    await caller.recipe.importFromReference({ recipeExternalUid: recipeUid, referenceExternalUid: refUid })
    await caller.recipe.importFromReference({ recipeExternalUid: recipeUid, referenceExternalUid: refUid })

    const recipe = await caller.recipe.get({ externalUid: recipeUid })
    expect(recipe.sources).toHaveLength(1)
  })
})

describe('recipe.delete (protectedProcedure)', () => {
  it('removes shop_item and shop_recipe rows when deleting a recipe that is on the shop', async () => {
    const caller = makeProtectedCaller(chef)

    const { externalUid } = await caller.recipe.create({ title: 'Deletable Recipe' })
    const [foodItem] = await sql<[{ id: number }]>`SELECT id FROM core.item WHERE name = 'Salt' LIMIT 1`
    await sql`
      INSERT INTO core.recipe_item (recipe_id, kind, name, item_id, position)
      VALUES (
        (SELECT id FROM core.recipe WHERE external_uid = ${externalUid}),
        'ingredient', 'Salt', ${foodItem.id}, 1
      )
    `

    await caller.grocery.addRecipe({ recipeExternalUid: externalUid })

    const before = await caller.grocery.list()
    expect(before.items.some(i => Number(i.item_id) === Number(foodItem.id))).toBe(true)

    await caller.recipe.delete({ externalUid })

    const shopItems = await sql<Array<{ id: number }>>`
      SELECT si.id FROM core.shop_item si
      JOIN core.recipe_item ri ON ri.id = si.recipe_item_id
      JOIN core.recipe r ON r.id = ri.recipe_id
      WHERE r.external_uid = ${externalUid}
    `
    expect(shopItems).toHaveLength(0)

    const shopRecipes = await sql<Array<{ id: number }>>`
      SELECT sr.id FROM core.shop_recipe sr
      JOIN core.recipe r ON r.id = sr.recipe_id
      WHERE r.external_uid = ${externalUid}
    `
    expect(shopRecipes).toHaveLength(0)

    const after = await caller.grocery.list()
    const recipeUids = after.items.flatMap(i => i.recipes.map(r => r.recipe_external_uid))
    expect(recipeUids).not.toContain(externalUid)
  })
})

describe('recipe.updateIngredient (protectedProcedure)', () => {
  it('promotes kind to ingredient when a food item is assigned', async () => {
    const caller = makeProtectedCaller(chef)

    // Create a recipe and add a null-item ingredient (simulates a legacy text row)
    const recipe = await caller.recipe.create({ title: 'Test Recipe' })
    const [{ id: itemId }] = await sql<[{ id: number }]>`
      INSERT INTO core.recipe_item (recipe_id, kind, name, position)
      VALUES (
        (SELECT id FROM core.recipe WHERE external_uid = ${recipe.externalUid}),
        'ingredient', 'some raw text', 1
      )
      RETURNING id
    `

    const [foodItem] = await sql<[{ id: number }]>`SELECT id FROM core.item WHERE name = 'Salt' LIMIT 1`

    await caller.recipe.updateIngredient({ id: Number(itemId), externalUid: recipe.externalUid, itemId: Number(foodItem.id) })

    const [row] = await sql<[{ kind: string; item_id: number }]>`
      SELECT kind, item_id FROM core.recipe_item WHERE id = ${itemId}
    `
    expect(row.kind).toBe('ingredient')
    expect(row.item_id).toBe(foodItem.id)
  })

  it('re-parses variant text to resolve catchall ingredient to a real catalog item', async () => {
    const caller = makeProtectedCaller(chef)

    const [catchall] = await sql<[{ id: number }]>`SELECT id FROM core.item WHERE name = 'Other' AND chef_id IS NULL LIMIT 1`
    const [salt] = await sql<[{ id: number }]>`SELECT id FROM core.item WHERE name = 'Salt' LIMIT 1`

    const recipe = await caller.recipe.create({ title: 'Re-parse Test' })
    const [{ id: itemId }] = await sql<[{ id: number }]>`
      INSERT INTO core.recipe_item (recipe_id, kind, name, item_id, position)
      VALUES (
        (SELECT id FROM core.recipe WHERE external_uid = ${recipe.externalUid}),
        'ingredient', '1 tsp salt', ${catchall.id}, 1
      )
      RETURNING id
    `

    await caller.recipe.updateIngredient({
      id: Number(itemId),
      externalUid: recipe.externalUid,
      variantText: '1 tsp salt',
    })

    const [row] = await sql<[{ item_id: number }]>`SELECT item_id FROM core.recipe_item WHERE id = ${itemId}`
    expect(Number(row.item_id)).toBe(Number(salt.id))
  })
})
