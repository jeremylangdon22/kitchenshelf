import { z } from 'zod'
import type { OpenApiMeta } from 'trpc-to-openapi'
import { TRPCError } from '@trpc/server'
import { router, protectedProcedure } from '../trpc'
import { getDb, ChefEventType, logChefEvent } from '@gourmise/db'

export function formatIngredientQuantity(
  count: number | null,
  quantity: number | null,
  unitName: string | null,
  unitPluralName: string | null,
  modifier: string | null,
): string | null {
  function fmtNum(n: number): string {
    const FRACS: [number, string][] = [[1/4,'¼'],[1/3,'⅓'],[1/2,'½'],[2/3,'⅔'],[3/4,'¾']]
    const whole = Math.floor(n)
    const frac = n - whole
    const fracStr = FRACS.find(([v]) => Math.abs(frac - v) < 0.005)?.[1]
    if (whole === 0) return fracStr ?? String(n)
    if (Math.abs(frac) < 0.005) return String(whole)
    return fracStr ? `${whole}${fracStr}` : String(n)
  }
  function pluralUnit(n: number, name: string | null, plural: string | null): string {
    if (!name) return ''
    return n > 1 && plural ? plural : name
  }

  if (count !== null && modifier) {
    const mod = count > 1 ? modifier + (modifier.endsWith('s') ? '' : 's') : modifier
    if (quantity !== null && unitName) {
      return `${fmtNum(count)} ${fmtNum(quantity)} ${pluralUnit(quantity, unitName, unitPluralName)} ${mod}`
    }
    return `${fmtNum(count)} ${mod}`
  }
  if (count !== null && unitName) return `${fmtNum(count)} ${pluralUnit(count, unitName, unitPluralName)}`
  if (quantity !== null && unitName) {
    const base = `${fmtNum(quantity)} ${pluralUnit(quantity, unitName, unitPluralName)}`
    return modifier ? `${base} ${modifier}` : base
  }
  if (count !== null) return fmtNum(count)
  if (quantity !== null) return fmtNum(quantity)
  return modifier ?? null
}

export function buildQuantityDisplay(
  count: number | null,
  quantity: number | null,
  unitName: string | null,
  unitPluralName: string | null,
  modifier: string | null,
): string | null {
  return formatIngredientQuantity(count, quantity, unitName, unitPluralName, modifier)
}

type RawContribution = {
  recipe_external_uid: string
  recipe_title: string
  ing_count: number | null
  ing_quantity: number | null
  unit_name: string | null
  unit_plural_name: string | null
  modifier: string | null
  variant_text: string | null
}

async function getOrCreateShop(sql: ReturnType<typeof getDb>, chefId: number): Promise<number> {
  const rows = await sql<Array<{ id: number }>>`
    SELECT id FROM shop WHERE chef_id = ${chefId} AND is_active = TRUE ORDER BY id LIMIT 1
  `
  if (rows.length > 0) return rows[0].id

  const pantries = await sql<Array<{ id: number }>>`
    SELECT id FROM pantry WHERE chef_id = ${chefId} AND is_default = TRUE
  `
  if (pantries.length === 0) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'No pantry found.' })

  const created = await sql<Array<{ id: number }>>`
    INSERT INTO shop (chef_id, pantry_id, name, is_active)
    VALUES (${chefId}, ${pantries[0].id}, 'My Grocery List', TRUE)
    RETURNING id
  `
  return created[0].id
}

export const groceryRouter = router({
  list: protectedProcedure
    .meta({ openapi: { method: 'GET', path: '/shop', tags: ['Shop'], summary: 'Get the active shop list', protect: true } } satisfies OpenApiMeta)
    .output(z.object({
      id:    z.coerce.number().nullable(),
      name:  z.string(),
      items: z.array(z.object({
        item_id:    z.coerce.number(),
        name:       z.string(),
        is_checked: z.boolean(),
        is_staple:  z.boolean(),
        low_level:  z.string().nullable(),
        recipes:    z.array(z.object({
          recipe_external_uid: z.string(),
          recipe_title:        z.string(),
          quantity_display:    z.string().nullable(),
          variant_text:        z.string().nullable(),
        })),
      })),
    }))
    .query(async ({ ctx }) => {
    const sql = getDb()
    const shops = await sql<Array<{ id: number; name: string }>>`
      SELECT id, name FROM shop WHERE chef_id = ${ctx.chef.id} AND is_active = TRUE ORDER BY id LIMIT 1
    `
    if (shops.length === 0) return { id: null as number | null, name: 'My Grocery List', items: [] }
    const shop = shops[0]

    const rows = await sql<Array<{
      item_id: number
      name: string
      is_checked: boolean
      is_staple: boolean
      low_level: string | null
      recipe_contributions: unknown
    }>>`
      SELECT
        i.id AS item_id,
        i.name,
        COALESCE(MAX(sis.status) = 'purchased', FALSE) AS is_checked,
        COALESCE(pi.is_staple, FALSE) AS is_staple,
        pi.low_level,
        json_agg(
          json_build_object(
            'recipe_external_uid', r.external_uid,
            'recipe_title',        r.title,
            'ing_count',           ri.count,
            'ing_quantity',        ri.quantity,
            'unit_name',           u.name,
            'unit_plural_name',    u.plural_name,
            'modifier',            ri.modifier,
            'variant_text',        ri.variant_text
          ) ORDER BY r.id, ri.position
        ) AS recipe_contributions
      FROM shop_item si
      JOIN recipe_item ri ON ri.id = si.recipe_item_id
      JOIN item i ON i.id = si.item_id
      JOIN recipe r ON r.id = ri.recipe_id
      LEFT JOIN unit u ON u.id = ri.unit_id
      LEFT JOIN pantry p ON p.chef_id = ${ctx.chef.id} AND p.is_default = TRUE
      LEFT JOIN pantry_item pi ON pi.pantry_id = p.id AND pi.item_id = si.item_id
      LEFT JOIN shop_item_status sis ON sis.shop_id = si.shop_id AND sis.item_id = si.item_id
      WHERE si.shop_id = ${shop.id}
      GROUP BY i.id, i.name, pi.is_staple, pi.low_level
      ORDER BY MIN(si.created_at)
    `

    return {
      id: shop.id as number,
      name: shop.name as string,
      items: rows.map(row => {
        const contributions = (row.recipe_contributions as RawContribution[]) ?? []
        return {
          item_id: row.item_id,
          name: row.name,
          is_checked: row.is_checked,
          is_staple: row.is_staple,
          low_level: row.low_level,
          recipes: contributions.map(c => ({
            recipe_external_uid: c.recipe_external_uid,
            recipe_title: c.recipe_title,
            quantity_display: buildQuantityDisplay(c.ing_count, c.ing_quantity, c.unit_name, c.unit_plural_name, c.modifier),
            variant_text: c.variant_text,
          })),
        }
      }),
    }
  }),

  listRecipeUids: protectedProcedure
    .meta({ openapi: { method: 'GET', path: '/shop/recipe-uids', tags: ['Shop'], summary: 'List external UIDs of recipes on the active shop list', protect: true } } satisfies OpenApiMeta)
    .output(z.array(z.string()))
    .query(async ({ ctx }) => {
    const sql = getDb()
    const rows = await sql<Array<{ external_uid: string }>>`
      SELECT r.external_uid
      FROM shop_recipe gr
      JOIN shop g ON g.id = gr.shop_id
      JOIN recipe r ON r.id = gr.recipe_id
      WHERE g.chef_id = ${ctx.chef.id} AND g.is_active = TRUE
    `
    return rows.map(r => r.external_uid)
  }),

  toggleItem: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/shop/items/{itemId}/toggle', tags: ['Shop'], summary: 'Toggle an item as purchased on the shop list', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ itemId: z.coerce.number().int().positive() }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const shops = await sql<Array<{ id: number }>>`
        SELECT id FROM shop WHERE chef_id = ${ctx.chef.id} AND is_active = TRUE ORDER BY id LIMIT 1
      `
      if (shops.length === 0) throw new TRPCError({ code: 'NOT_FOUND' })
      const shopId = shops[0].id

      const onShop = await sql`
        SELECT id FROM shop_item WHERE shop_id = ${shopId} AND item_id = ${input.itemId} LIMIT 1
      `
      if (onShop.length === 0) throw new TRPCError({ code: 'NOT_FOUND' })

      const existing = await sql<Array<{ status: string }>>`
        SELECT status FROM shop_item_status WHERE shop_id = ${shopId} AND item_id = ${input.itemId}
      `
      if (existing.length > 0 && existing[0].status === 'purchased') {
        await sql`DELETE FROM shop_item_status WHERE shop_id = ${shopId} AND item_id = ${input.itemId}`
      } else {
        await sql`
          INSERT INTO shop_item_status (shop_id, item_id, status)
          VALUES (${shopId}, ${input.itemId}, 'purchased')
          ON CONFLICT (shop_id, item_id) DO UPDATE SET status = 'purchased', updated_at = NOW()
        `
      }
      return { success: true as const }
    }),

  addRecipe: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/shop/recipes', tags: ['Shop'], summary: 'Add a recipe to the shop list', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ recipeExternalUid: z.string() }))
    .output(z.object({ added: z.coerce.number() }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()

      const recipeRows = await sql<Array<{ id: number; title: string }>>`
        SELECT id, title FROM recipe
        WHERE external_uid = ${input.recipeExternalUid} AND chef_id = ${ctx.chef.id} AND deleted_at IS NULL
      `
      if (recipeRows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recipe not found.' })
      const recipe = recipeRows[0]

      const shopId = await getOrCreateShop(sql, ctx.chef.id)

      await sql`
        INSERT INTO shop_recipe (shop_id, recipe_id)
        VALUES (${shopId}, ${recipe.id})
        ON CONFLICT (shop_id, recipe_id) DO NOTHING
      `

      const recipeItems = await sql<Array<{ id: number; item_id: number }>>`
        SELECT id, item_id FROM recipe_item
        WHERE recipe_id = ${recipe.id} AND kind = 'ingredient' AND item_id IS NOT NULL
      `

      let added = 0
      for (const ri of recipeItems) {
        const result = await sql`
          INSERT INTO shop_item (shop_id, item_id, recipe_item_id)
          VALUES (${shopId}, ${ri.item_id}, ${ri.id})
          ON CONFLICT DO NOTHING
        `
        if (result.count > 0) added++
      }

      await logChefEvent(sql, ctx.chef.id, ChefEventType.GROCERY_RECIPE_ADDED, { title: recipe.title, added })
      return { added }
    }),

  removeRecipe: protectedProcedure
    .meta({ openapi: { method: 'DELETE', path: '/shop/recipes/{recipeExternalUid}', tags: ['Shop'], summary: 'Remove a recipe from the shop list', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ recipeExternalUid: z.string() }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()

      const recipeRows = await sql<Array<{ id: number; title: string }>>`
        SELECT id, title FROM recipe WHERE external_uid = ${input.recipeExternalUid} AND chef_id = ${ctx.chef.id}
      `
      if (recipeRows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recipe not found.' })
      const recipe = recipeRows[0]

      const shops = await sql<Array<{ id: number }>>`
        SELECT id FROM shop WHERE chef_id = ${ctx.chef.id} AND is_active = TRUE ORDER BY id LIMIT 1
      `
      if (shops.length === 0) return { success: true as const }
      const shopId = shops[0].id

      await sql`DELETE FROM shop_recipe WHERE shop_id = ${shopId} AND recipe_id = ${recipe.id}`

      await sql`
        DELETE FROM shop_item
        WHERE shop_id = ${shopId}
          AND recipe_item_id IN (
            SELECT id FROM recipe_item WHERE recipe_id = ${recipe.id}
          )
      `

      // Clean up purchased status for items no longer on the shop
      await sql`
        DELETE FROM shop_item_status sis
        WHERE sis.shop_id = ${shopId}
          AND NOT EXISTS (
            SELECT 1 FROM shop_item si WHERE si.shop_id = sis.shop_id AND si.item_id = sis.item_id
          )
      `

      await logChefEvent(sql, ctx.chef.id, ChefEventType.GROCERY_RECIPE_ADDED, { title: recipe.title, added: 0 })
      return { success: true as const }
    }),
})
