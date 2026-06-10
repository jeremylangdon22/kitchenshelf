import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { getDb, generateExternalUid, ensureChefProvisioned } from '@gourmise/db'

// Uses local postgres — DATABASE_URL must be set in environment
const sql = getDb()

const TEST_CLERK_UID = 'test_clerk_uid_food_item_seeder'
const TEST_EMAIL = 'food-item-seeder-integration-test@gourmise.test'
// Prefix for test food item names — avoids collisions with real seeded data
const P = 'z_seeder_test_'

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
    VALUES (${chefId}, ${generateExternalUid()}, 'Seeder Test Recipe', 'draft')
    RETURNING id
  `
  recipeId = recipe.id
})

afterEach(async () => {
  await sql`DELETE FROM recipe_item WHERE recipe_id = ${recipeId}`
  await sql`DELETE FROM recipe WHERE id = ${recipeId}`
  // Chef-owned food items must be removed before deleting the chef
  await sql`DELETE FROM item WHERE chef_id = ${chefId}`
  // Test seeded items (chef_id IS NULL)
  await sql`DELETE FROM item WHERE name LIKE ${P + '%'} AND chef_id IS NULL`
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

// Runs the Phase 1 collapse logic scoped to a specific seeded item.
// Mirrors the production DO block but avoids touching real seeded data.
async function runCollapse(seededItemId: number): Promise<void> {
  await sql.unsafe(`
    DO $$
    DECLARE
      seeded    RECORD;
      chef_copy RECORD;
    BEGIN
      SELECT * INTO seeded FROM item WHERE id = ${seededItemId};

      FOR chef_copy IN
        SELECT fi.id
        FROM item fi
        WHERE fi.name = seeded.name
          AND COALESCE(fi.catalog_id, -1) = COALESCE(seeded.catalog_id, -1)
          AND fi.chef_id IS NOT NULL
          AND (fi.ingredient_singular_name IS NULL
               OR fi.ingredient_singular_name = seeded.ingredient_singular_name)
      LOOP
        UPDATE recipe_item
          SET item_id = seeded.id
          WHERE item_id = chef_copy.id;

        DELETE FROM pantry_item
          WHERE item_id = chef_copy.id
            AND EXISTS (
              SELECT 1 FROM pantry_item pi2
              WHERE pi2.pantry_id = pantry_item.pantry_id
                AND pi2.item_id = seeded.id
            );
        UPDATE pantry_item
          SET item_id = seeded.id
          WHERE item_id = chef_copy.id;

        UPDATE shop_item
          SET item_id = seeded.id
          WHERE item_id = chef_copy.id;

        DELETE FROM item WHERE id = chef_copy.id;
      END LOOP;
    END;
    $$
  `)
}

// Runs the Phase 2 remove logic scoped to a specific removed item.
// Mirrors the production DO block but avoids touching real seeded data.
async function runRemove(removedItemId: number): Promise<void> {
  await sql.unsafe(`
    DO $$
    DECLARE
      removed     RECORD;
      chef_rec    RECORD;
      new_item_id BIGINT;
    BEGIN
      SELECT * INTO removed FROM item WHERE id = ${removedItemId};

      FOR chef_rec IN
        SELECT DISTINCT r.chef_id
        FROM recipe_item i
        JOIN recipe r ON i.recipe_id = r.id
        WHERE i.item_id = removed.id
      LOOP
        SELECT id INTO new_item_id
        FROM item
        WHERE name = removed.name
          AND COALESCE(catalog_id, -1) = COALESCE(removed.catalog_id, -1)
          AND chef_id = chef_rec.chef_id;

        IF new_item_id IS NULL THEN
          INSERT INTO item
            (name, catalog_id, chef_id, is_seeded,
             ingredient_singular_name)
          VALUES
            (removed.name, removed.catalog_id, chef_rec.chef_id, FALSE,
             removed.ingredient_singular_name)
          RETURNING id INTO new_item_id;
        END IF;

        UPDATE recipe_item
          SET item_id = new_item_id
          FROM recipe r
          WHERE recipe_item.item_id = removed.id
            AND recipe_item.recipe_id = r.id
            AND r.chef_id = chef_rec.chef_id;

        DELETE FROM pantry_item pi
          USING pantry p
          WHERE pi.pantry_id = p.id
            AND p.chef_id = chef_rec.chef_id
            AND pi.item_id = removed.id
            AND EXISTS (
              SELECT 1 FROM pantry_item pi2
              WHERE pi2.pantry_id = pi.pantry_id
                AND pi2.item_id = new_item_id
            );
        UPDATE pantry_item pi
          SET item_id = new_item_id
          FROM pantry p
          WHERE pi.pantry_id = p.id
            AND p.chef_id = chef_rec.chef_id
            AND pi.item_id = removed.id;

        UPDATE shop_item gi
          SET item_id = new_item_id
          FROM shop g
          WHERE gi.shop_id = g.id
            AND g.chef_id = chef_rec.chef_id
            AND gi.item_id = removed.id;
      END LOOP;

      UPDATE item SET deleted_at = NOW() WHERE id = removed.id;
    END;
    $$
  `)
}

// ---------------------------------------------------------------------------
// Phase 1 — Collapse
// ---------------------------------------------------------------------------

describe('Phase 1 — collapse chef copy into seeded item', () => {
  it('collapses a plain chef copy and repoints ingredients', async () => {
    const [seeded] = await sql`
      INSERT INTO item (name, chef_id, is_seeded, seeded_at)
      VALUES (${P + 'Garlic'}, NULL, TRUE, NOW())
      RETURNING id
    `
    const [chefCopy] = await sql`
      INSERT INTO item (name, chef_id, is_seeded)
      VALUES (${P + 'Garlic'}, ${chefId}, FALSE)
      RETURNING id
    `
    await sql`
      INSERT INTO recipe_item (recipe_id, kind, name, item_id, position)
      VALUES (${recipeId}, 'ingredient', ${P + 'Garlic'}, ${chefCopy.id}, 0)
    `

    await runCollapse(seeded.id)

    const [ingredient] = await sql`SELECT item_id FROM recipe_item WHERE recipe_id = ${recipeId}`
    expect(ingredient.item_id).toBe(seeded.id)

    const copies = await sql`SELECT id FROM item WHERE id = ${chefCopy.id}`
    expect(copies).toHaveLength(0)
  })

  it('collapses a chef copy whose singular name matches the seeded item', async () => {
    const [seeded] = await sql`
      INSERT INTO item (name, chef_id, is_seeded, seeded_at, ingredient_singular_name)
      VALUES (${P + 'Eggs'}, NULL, TRUE, NOW(), 'Egg')
      RETURNING id
    `
    const [chefCopy] = await sql`
      INSERT INTO item (name, chef_id, is_seeded, ingredient_singular_name)
      VALUES (${P + 'Eggs'}, ${chefId}, FALSE, 'Egg')
      RETURNING id
    `
    await sql`
      INSERT INTO recipe_item (recipe_id, kind, name, item_id, position)
      VALUES (${recipeId}, 'ingredient', ${P + 'Eggs'}, ${chefCopy.id}, 0)
    `

    await runCollapse(seeded.id)

    const [ingredient] = await sql`SELECT item_id FROM recipe_item WHERE recipe_id = ${recipeId}`
    expect(ingredient.item_id).toBe(seeded.id)

    const copies = await sql`SELECT id FROM item WHERE id = ${chefCopy.id}`
    expect(copies).toHaveLength(0)
  })

  it('does not collapse a chef copy with a divergent singular name', async () => {
    const [seeded] = await sql`
      INSERT INTO item (name, chef_id, is_seeded, seeded_at, ingredient_singular_name)
      VALUES (${P + 'Eggs'}, NULL, TRUE, NOW(), 'Egg')
      RETURNING id
    `
    const [chefCopy] = await sql`
      INSERT INTO item (name, chef_id, is_seeded, ingredient_singular_name)
      VALUES (${P + 'Eggs'}, ${chefId}, FALSE, 'Eggy')
      RETURNING id
    `
    await sql`
      INSERT INTO recipe_item (recipe_id, kind, name, item_id, position)
      VALUES (${recipeId}, 'ingredient', ${P + 'Eggs'}, ${chefCopy.id}, 0)
    `

    await runCollapse(seeded.id)

    const [ingredient] = await sql`SELECT item_id FROM recipe_item WHERE recipe_id = ${recipeId}`
    expect(ingredient.item_id).toBe(chefCopy.id)

    const copies = await sql`SELECT id FROM item WHERE id = ${chefCopy.id}`
    expect(copies).toHaveLength(1)
  })
})

  it('collapses a chef copy when seeded item was first-time inserted (seeded_at IS NULL)', async () => {
    // Simulates adding a new item to R__seed_food_items.sql for the first time.
    // The INSERT does not set seeded_at, so it is NULL. The seed must backfill
    // seeded_at = NOW() before the promotion loop runs, or chef copies are missed.
    const [seeded] = await sql`
      INSERT INTO item (name, chef_id, is_seeded)
      VALUES (${P + 'NewItem'}, NULL, TRUE)
      RETURNING id
    `
    const [chefCopy] = await sql`
      INSERT INTO item (name, chef_id, is_seeded)
      VALUES (${P + 'NewItem'}, ${chefId}, FALSE)
      RETURNING id
    `
    await sql`
      INSERT INTO recipe_item (recipe_id, kind, name, item_id, position)
      VALUES (${recipeId}, 'ingredient', ${P + 'NewItem'}, ${chefCopy.id}, 0)
    `

    // Backfill step from the seed (promotion loop relies on seeded_at = NOW())
    await sql`
      UPDATE item SET seeded_at = NOW()
      WHERE id = ${seeded.id} AND seeded_at IS NULL
    `

    await runCollapse(seeded.id)

    const [ingredient] = await sql`SELECT item_id FROM recipe_item WHERE recipe_id = ${recipeId}`
    expect(ingredient.item_id).toBe(seeded.id)

    const copies = await sql`SELECT id FROM item WHERE id = ${chefCopy.id}`
    expect(copies).toHaveLength(0)
  })

// ---------------------------------------------------------------------------
// Phase 2 — Remove
// ---------------------------------------------------------------------------

describe('Phase 2 — remove a seeded item dropped from the list', () => {
  it('creates a chef copy, repoints ingredients, and soft-deletes the platform item', async () => {
    const [removed] = await sql`
      INSERT INTO item (name, chef_id, is_seeded, seeded_at)
      VALUES (${P + 'OldSpice'}, NULL, TRUE, NOW() - interval '1 day')
      RETURNING id
    `
    await sql`
      INSERT INTO recipe_item (recipe_id, kind, name, item_id, position)
      VALUES (${recipeId}, 'ingredient', ${P + 'OldSpice'}, ${removed.id}, 0)
    `

    await runRemove(removed.id)

    const [platform] = await sql`SELECT deleted_at FROM item WHERE id = ${removed.id}`
    expect(platform.deleted_at).not.toBeNull()

    const [copy] = await sql`
      SELECT id FROM item
      WHERE name = ${P + 'OldSpice'} AND chef_id = ${chefId}
    `
    expect(copy).toBeDefined()

    const [ingredient] = await sql`SELECT item_id FROM recipe_item WHERE recipe_id = ${recipeId}`
    expect(ingredient.item_id).toBe(copy.id)
  })

  it('soft-deletes a removed seeded item with no chef references', async () => {
    const [removed] = await sql`
      INSERT INTO item (name, chef_id, is_seeded, seeded_at)
      VALUES (${P + 'UnusedItem'}, NULL, TRUE, NOW() - interval '1 day')
      RETURNING id
    `

    await runRemove(removed.id)

    const [platform] = await sql`SELECT deleted_at FROM item WHERE id = ${removed.id}`
    expect(platform.deleted_at).not.toBeNull()

    const copies = await sql`
      SELECT id FROM item WHERE name = ${P + 'UnusedItem'} AND chef_id IS NOT NULL
    `
    expect(copies).toHaveLength(0)
  })

  it('copies singular name to the chef copy', async () => {
    const [removed] = await sql`
      INSERT INTO item (name, chef_id, is_seeded, seeded_at, ingredient_singular_name)
      VALUES (${P + 'Tomato'}, NULL, TRUE, NOW() - interval '1 day', 'Tomato')
      RETURNING id
    `
    await sql`
      INSERT INTO recipe_item (recipe_id, kind, name, item_id, position)
      VALUES (${recipeId}, 'ingredient', ${P + 'Tomato'}, ${removed.id}, 0)
    `

    await runRemove(removed.id)

    const [copy] = await sql`
      SELECT ingredient_singular_name FROM item
      WHERE name = ${P + 'Tomato'} AND chef_id = ${chefId}
    `
    expect(copy.ingredient_singular_name).toBe('Tomato')
  })
})
