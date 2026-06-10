import { z } from 'zod'
import type { OpenApiMeta } from 'trpc-to-openapi'
import { router, protectedProcedure } from '../trpc'
import { getDb, generateExternalUid, ChefEventType, logChefEvent } from '@gourmise/db'
import { getLogLevel } from '../lib/log-level'
import { TRPCError } from '@trpc/server'
import { parseIngredientLine, extractFromPdf, extractFromHtml } from '@gourmise/ingest'
import { deleteImage } from '../lib/cloudinary'
export type { ParsedIngredient } from '@gourmise/ingest'

export const recipeRouter = router({
  listUnits: protectedProcedure
    .meta({ openapi: { method: 'GET', path: '/recipes/units', tags: ['Recipes'], summary: 'List all units of measure', protect: true } } satisfies OpenApiMeta)
    .output(z.array(z.object({
      id:          z.coerce.number(),
      name:        z.string(),
      plural_name: z.string(),
    })))
    .query(async () => {
    const sql = getDb()
    return sql<Array<{ id: number; name: string; plural_name: string }>>`
      SELECT id, name, plural_name FROM unit ORDER BY id
    `
  }),

  listAllItems: protectedProcedure
    .meta({ openapi: { method: 'GET', path: '/recipes/items', tags: ['Recipes'], summary: 'List all food items visible to the current chef', protect: true } } satisfies OpenApiMeta)
    .output(z.array(z.object({
      id:                  z.coerce.number(),
      catalog_id:          z.coerce.number().nullable(),
      catalog_name:        z.string().nullable(),
      catalog_parent_name: z.string().nullable(),
      name:                z.string(),
      chef_id:             z.coerce.number().nullable(),
    })))
    .query(async ({ ctx }) => {
    const sql = getDb()
    return sql<Array<{ id: number; catalog_id: number | null; catalog_name: string | null; catalog_parent_name: string | null; name: string; chef_id: number | null }>>`
      SELECT fi.id, fi.catalog_id, sub.name AS catalog_name, cat.name AS catalog_parent_name, fi.name, fi.chef_id
      FROM item fi
      JOIN catalog sub ON sub.id = fi.catalog_id
      JOIN catalog cat ON cat.id = sub.parent_id
      WHERE (fi.chef_id IS NULL OR fi.chef_id = ${ctx.chef.id}) AND fi.deleted_at IS NULL
      ORDER BY fi.name
    `
  }),

  listItemParts: protectedProcedure
    .meta({ openapi: { method: 'GET', path: '/recipes/item-parts', tags: ['Recipes'], summary: 'List all item parts for ingredient parsing', protect: true } } satisfies OpenApiMeta)
    .output(z.array(z.object({
      name:                     z.string(),
      ingredient_singular_name: z.string().nullable(),
      item_id:                  z.coerce.number(),
      item_name:                z.string(),
    })))
    .query(async () => {
    const sql = getDb()
    return sql<Array<{ name: string; ingredient_singular_name: string | null; item_id: number; item_name: string }>>`
      SELECT ip.name, ip.ingredient_singular_name, ip.item_id, i.name AS item_name
      FROM item_part ip
      JOIN item i ON i.id = ip.item_id
      ORDER BY ip.name
    `
  }),

  createChefItem: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/recipes/chef-items', tags: ['Recipes'], summary: 'Create a custom food item for use in recipes', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      name:      z.string().min(1),
      catalogId: z.number().int().positive(),
    }))
    .output(z.object({ id: z.coerce.number(), name: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const catalogRows = await sql<Array<{ kind: string }>>`
        SELECT kind FROM catalog WHERE id = ${input.catalogId} AND parent_id IS NOT NULL
      `
      if (catalogRows.length === 0) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid catalog category.' })
      const rows = await sql<Array<{ id: number; name: string }>>`
        INSERT INTO item (name, catalog_id, chef_id, kind)
        VALUES (${input.name}, ${input.catalogId}, ${ctx.chef.id}, ${catalogRows[0].kind})
        RETURNING id, name
      `
      return { id: rows[0].id as number, name: rows[0].name as string }
    }),

  list: protectedProcedure
    .meta({ openapi: { method: 'GET', path: '/recipes', tags: ['Recipes'], summary: 'List all recipes for the current chef', protect: true } } satisfies OpenApiMeta)
    .output(z.array(z.object({
      id:                z.coerce.number(),
      external_uid:      z.string(),
      title:             z.string(),
      status:            z.string(),
      created_at:        z.coerce.string(),
      updated_at:        z.coerce.string(),
      primary_photo_url: z.string().nullable(),
    })))
    .query(async ({ ctx }) => {
    const sql = getDb()
    return sql<Array<{
      id: number
      external_uid: string
      title: string
      status: string
      created_at: string
      updated_at: string
      primary_photo_url: string | null
    }>>`
      SELECT r.id, r.external_uid, r.title, r.status, r.created_at, r.updated_at,
        (
          SELECT a.url
          FROM recipe_photo rp
          JOIN asset a ON a.id = rp.asset_id
          WHERE rp.recipe_id = r.id
          ORDER BY rp.is_primary DESC, rp.position
          LIMIT 1
        ) AS primary_photo_url
      FROM recipe r
      WHERE r.chef_id = ${ctx.chef.id}
        AND r.is_deleted = FALSE
      ORDER BY r.updated_at DESC
    `
  }),

  get: protectedProcedure
    .meta({ openapi: { method: 'GET', path: '/recipes/{externalUid}', tags: ['Recipes'], summary: 'Get a recipe by external UID', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ externalUid: z.string() }))
    .output(z.object({
      id:            z.coerce.number(),
      external_uid:  z.string(),
      title:         z.string(),
      description:   z.string().nullable(),
      serving_count: z.coerce.number().nullable(),
      note:          z.string().nullable(),
      status:        z.string(),
      created_at:    z.coerce.string(),
      updated_at:    z.coerce.string(),
      ingredients: z.array(z.object({
        id:                           z.coerce.number(),
        name:                         z.string(),
        item_id:                      z.coerce.number().nullable(),
        item_name:                    z.string().nullable(),
        item_ingredient_singular_name: z.string().nullable(),
        count:                        z.coerce.number().nullable(),
        quantity:                     z.coerce.number().nullable(),
        unit_id:                      z.coerce.number().nullable(),
        unit_name:                    z.string().nullable(),
        unit_plural_name:             z.string().nullable(),
        modifier:                     z.string().nullable(),
        variant_text:                 z.string().nullable(),
        note:                         z.string().nullable(),
        reference_line:               z.string().nullable(),
        position:                     z.coerce.number(),
        kind:                         z.string(),
      })),
      steps: z.array(z.object({
        id:          z.coerce.number(),
        kind:        z.string(),
        instruction: z.string(),
        note:        z.string().nullable(),
        position:    z.coerce.number(),
      })),
      sources: z.array(z.object({
        external_uid: z.string(),
        title:        z.string().nullable(),
        url:          z.string().nullable(),
        source_url:   z.string().nullable(),
        pdf_filename: z.string().nullable(),
      })),
      photos: z.array(z.object({
        id:         z.coerce.number(),
        url:        z.string(),
        is_primary: z.boolean(),
        position:   z.coerce.number(),
        credit:     z.string().nullable(),
      })),
    }))
    .query(async ({ ctx, input }) => {
      const sql = getDb()

      const rows = await sql<Array<{
        id: number
        external_uid: string
        title: string
        description: string | null
        serving_count: number | null
        note: string | null
        status: string
        created_at: string
        updated_at: string
      }>>`
        SELECT id, external_uid, title, description, serving_count, note, status, created_at, updated_at
        FROM recipe
        WHERE external_uid = ${input.externalUid}
          AND chef_id = ${ctx.chef.id}
          AND is_deleted = FALSE
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recipe not found.' })
      const recipe = rows[0]

      const ingredients = await sql<Array<{
        id: number
        name: string
        item_id: number | null
        item_name: string | null
        item_ingredient_singular_name: string | null
        count: number | null
        quantity: number | null
        unit_id: number | null
        unit_name: string | null
        unit_plural_name: string | null
        modifier: string | null
        variant_text: string | null
        note: string | null
        reference_line: string | null
        position: number
        kind: string
      }>>`
        SELECT
          i.id, i.name,
          i.item_id, fi.name AS item_name,
          fi.ingredient_singular_name AS item_ingredient_singular_name,
          i.count, i.quantity, i.unit_id, u.name AS unit_name, u.plural_name AS unit_plural_name,
          i.modifier, i.variant_text, i.note, i.reference_line, i.position,
          i.kind
        FROM recipe_item i
        LEFT JOIN item fi ON fi.id = i.item_id
        LEFT JOIN unit u ON u.id = i.unit_id
        WHERE i.recipe_id = ${recipe.id}
        ORDER BY i.position
      `

      const steps = await sql<Array<{
        id: number
        kind: string
        instruction: string
        note: string | null
        position: number
      }>>`
        SELECT id, kind, instruction, note, position
        FROM recipe_step
        WHERE recipe_id = ${recipe.id}
        ORDER BY position
      `

      const sources = await sql<Array<{ external_uid: string; title: string | null; url: string | null; source_url: string | null; pdf_filename: string | null }>>`
        SELECT r.external_uid, r.title, r.url, r.source_url, r.pdf_filename
        FROM recipe_reference rr
        JOIN reference r ON r.id = rr.reference_id
        WHERE rr.recipe_id = ${recipe.id}
        ORDER BY rr.position
      `

      const photos = await sql<Array<{ id: number; url: string; is_primary: boolean; position: number; credit: string | null }>>`
        SELECT rp.id::int, a.url, rp.is_primary, rp.position, a.credit
        FROM recipe_photo rp
        JOIN asset a ON a.id = rp.asset_id
        WHERE rp.recipe_id = ${recipe.id}
        ORDER BY rp.position
      `

      return {
        ...recipe,
        ingredients,
        steps,
        sources,
        photos,
      }
    }),

  create: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/recipes', tags: ['Recipes'], summary: 'Create a new recipe', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ title: z.string() }))
    .output(z.object({ externalUid: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const externalUid = generateExternalUid()

      await sql`
        INSERT INTO recipe (external_uid, chef_id, title)
        VALUES (${externalUid}, ${ctx.chef.id}, ${input.title})
      `

      await logChefEvent(sql, ctx.chef.id, ChefEventType.RECIPE_CREATED, { title: input.title })
      return { externalUid }
    }),

  update: protectedProcedure
    .meta({ openapi: { method: 'PATCH', path: '/recipes/{externalUid}', tags: ['Recipes'], summary: 'Update a recipe', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      externalUid:  z.string(),
      title:        z.string().min(1).optional(),
      description:  z.string().nullable().optional(),
      servingCount: z.number().int().positive().nullable().optional(),
      note:         z.string().nullable().optional(),
      status:       z.enum(['draft', 'ready']).optional(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number; title: string }>>`
        SELECT id, title FROM recipe
        WHERE external_uid = ${input.externalUid}
          AND chef_id = ${ctx.chef.id}
          AND is_deleted = FALSE
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recipe not found.' })

      await sql`
        UPDATE recipe SET
          title        = COALESCE(${input.title ?? null}, title),
          description  = CASE WHEN ${input.description !== undefined} THEN ${input.description ?? null} ELSE description END,
          serving_count = CASE WHEN ${input.servingCount !== undefined} THEN ${input.servingCount ?? null} ELSE serving_count END,
          note         = CASE WHEN ${input.note !== undefined} THEN ${input.note ?? null} ELSE note END,
          status       = CASE WHEN ${input.status !== undefined} THEN ${input.status ?? null} ELSE status END
        WHERE id = ${rows[0].id}
      `
      await logChefEvent(sql, ctx.chef.id, ChefEventType.RECIPE_UPDATED, { title: input.title ?? rows[0].title })
      return { success: true as const }
    }),

  delete: protectedProcedure
    .meta({ openapi: { method: 'DELETE', path: '/recipes/{externalUid}', tags: ['Recipes'], summary: 'Delete a recipe', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ externalUid: z.string() }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number; title: string }>>`
        SELECT id, title FROM recipe
        WHERE external_uid = ${input.externalUid}
          AND chef_id = ${ctx.chef.id}
          AND is_deleted = FALSE
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recipe not found.' })

      const recipe = rows[0]

      await sql`
        UPDATE recipe SET is_deleted = TRUE, deleted_at = NOW()
        WHERE id = ${recipe.id}
      `

      const shops = await sql<Array<{ id: number }>>`
        SELECT id FROM shop WHERE chef_id = ${ctx.chef.id} AND is_active = TRUE ORDER BY id LIMIT 1
      `
      if (shops.length > 0) {
        const shopId = shops[0].id
        await sql`DELETE FROM shop_recipe WHERE shop_id = ${shopId} AND recipe_id = ${recipe.id}`
        await sql`
          DELETE FROM shop_item
          WHERE shop_id = ${shopId}
            AND recipe_item_id IN (
              SELECT id FROM recipe_item WHERE recipe_id = ${recipe.id}
            )
        `
        await sql`
          DELETE FROM shop_item_status sis
          WHERE sis.shop_id = ${shopId}
            AND NOT EXISTS (
              SELECT 1 FROM shop_item si WHERE si.shop_id = sis.shop_id AND si.item_id = sis.item_id
            )
        `
      }

      await logChefEvent(sql, ctx.chef.id, ChefEventType.RECIPE_DELETED, { title: recipe.title })
      return { success: true as const }
    }),

  addIngredient: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/recipes/{externalUid}/ingredients', tags: ['Recipes'], summary: 'Add an ingredient to a recipe', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      externalUid: z.string(),
      kind:        z.enum(['ingredient', 'text']).optional(),
      name:        z.string().optional(),
      itemId:      z.number().int().positive().nullable().optional(),
      count:       z.number().int().positive().nullable().optional(),
      quantity:    z.number().positive().nullable().optional(),
      unitId:      z.number().int().positive().nullable().optional(),
      modifier:     z.string().nullable().optional(),
      variantText:  z.string().nullable().optional(),
      note:         z.string().nullable().optional(),
    }))
    .output(z.object({ id: z.coerce.number() }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()

      const recipe = await sql<Array<{ id: number; title: string }>>`
        SELECT id, title FROM recipe
        WHERE external_uid = ${input.externalUid}
          AND chef_id = ${ctx.chef.id}
          AND is_deleted = FALSE
      `
      if (recipe.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recipe not found.' })

      const posRow = await sql<Array<{ max: number | null }>>`
        SELECT MAX(position) AS max FROM recipe_item WHERE recipe_id = ${recipe[0].id}
      `
      const position = (posRow[0].max ?? -1) + 1
      const kind = input.kind ?? 'ingredient'

      const rows = await sql<Array<{ id: number }>>`
        INSERT INTO recipe_item
          (recipe_id, kind, name, item_id, count, quantity, unit_id, modifier, variant_text, note, position)
        VALUES
          (${recipe[0].id}, ${kind}, ${input.name ?? ''},
           ${input.itemId ?? null}, ${input.count ?? null}, ${input.quantity ?? null}, ${input.unitId ?? null},
           ${input.modifier ?? null}, ${input.variantText ?? null}, ${input.note ?? null}, ${position})
        RETURNING id
      `

      if (kind === 'ingredient' && input.itemId) {
        const recipeItemId = rows[0].id
        await sql`
          INSERT INTO shop_item (shop_id, item_id, recipe_item_id)
          SELECT gr.shop_id, ${input.itemId}, ${recipeItemId}
          FROM shop_recipe gr
          JOIN shop g ON g.id = gr.shop_id
          WHERE gr.recipe_id = ${recipe[0].id}
            AND g.is_active = TRUE
          ON CONFLICT DO NOTHING
        `
      }

      const logLevel = await getLogLevel(sql, ctx.chef.id)
      if (logLevel === 'verbose') await logChefEvent(sql, ctx.chef.id, ChefEventType.RECIPE_EDITED, { title: recipe[0].title, action: 'ingredient added' })
      return { id: rows[0].id }
    }),

  updateIngredient: protectedProcedure
    .meta({ openapi: { method: 'PATCH', path: '/recipes/ingredients/{id}', tags: ['Recipes'], summary: 'Update a recipe ingredient', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      id:          z.number().int().positive(),
      externalUid: z.string(),
      name:        z.string().min(1).optional(),
      itemId:      z.number().int().positive().nullable().optional(),
      count:       z.number().int().positive().nullable().optional(),
      quantity:    z.number().positive().nullable().optional(),
      unitId:      z.number().int().positive().nullable().optional(),
      modifier:     z.string().nullable().optional(),
      variantText:  z.string().nullable().optional(),
      note:         z.string().nullable().optional(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()

      const rows = await sql<Array<{ id: number; title: string; item_id: number | null; kind: string; recipe_id: number }>>`
        SELECT i.id, r.title, i.item_id, i.kind, r.id AS recipe_id FROM recipe_item i
        JOIN recipe r ON r.id = i.recipe_id
        WHERE i.id = ${input.id}
          AND r.external_uid = ${input.externalUid}
          AND r.chef_id = ${ctx.chef.id}
          AND r.is_deleted = FALSE
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Ingredient not found.' })

      // If the ingredient is still on the catchall and the user is correcting the
      // variant text, re-parse to resolve a better catalog item automatically.
      let resolvedItemId = input.itemId
      if (input.variantText != null && input.variantText.trim() !== '') {
        const effectiveItemId = input.itemId !== undefined ? input.itemId : (rows[0].item_id ?? null)
        const [catchallRow] = await sql<Array<{ id: number }>>`
          SELECT id FROM item WHERE name = 'Other' AND chef_id IS NULL LIMIT 1
        `
        if (catchallRow != null && Number(effectiveItemId) === Number(catchallRow.id)) {
          const [units, items, partRows] = await Promise.all([
            sql<Array<{ id: number; name: string }>>`SELECT id, name FROM unit`,
            sql<Array<{ id: number; name: string }>>`
              SELECT id, name FROM item WHERE (chef_id IS NULL OR chef_id = ${ctx.chef.id}) AND deleted_at IS NULL
            `,
            sql<Array<{ name: string; item_id: number; ingredient_singular_name: string | null }>>`
              SELECT name, item_id, ingredient_singular_name FROM item_part
            `,
          ])
          const unitNameToId = new Map(units.map(u => [u.name, u.id]))
          const parts = partRows.map(p => ({ name: p.name, itemId: p.item_id, ingredientSingularName: p.ingredient_singular_name }))
          const parsed = parseIngredientLine(input.variantText.trim(), unitNameToId, items, parts, catchallRow.id)
          if (parsed.itemId !== catchallRow.id) resolvedItemId = parsed.itemId
        }
      }

      const updateItemId = resolvedItemId !== undefined
      await sql`
        UPDATE recipe_item SET
          name    = COALESCE(${input.name ?? null}, name),
          item_id = CASE WHEN ${updateItemId} THEN ${resolvedItemId ?? null} ELSE item_id END,
          kind    = CASE WHEN ${updateItemId && resolvedItemId != null} THEN 'ingredient' ELSE kind END,
          count        = CASE WHEN ${input.count !== undefined} THEN ${input.count ?? null} ELSE count END,
          quantity     = CASE WHEN ${input.quantity !== undefined} THEN ${input.quantity ?? null} ELSE quantity END,
          unit_id      = CASE WHEN ${input.unitId !== undefined} THEN ${input.unitId ?? null} ELSE unit_id END,
          modifier     = CASE WHEN ${input.modifier !== undefined} THEN ${input.modifier ?? null} ELSE modifier END,
          variant_text = CASE WHEN ${input.variantText !== undefined} THEN ${input.variantText ?? null} ELSE variant_text END,
          note         = CASE WHEN ${input.note !== undefined} THEN ${input.note ?? null} ELSE note END
        WHERE id = ${input.id}
      `

      // Sync shop if item_id changed — update or remove the shop_item row keyed by recipe_item_id
      const effectiveKind = (updateItemId && resolvedItemId != null) ? 'ingredient' : rows[0].kind
      if (updateItemId && effectiveKind === 'ingredient' && Number(resolvedItemId) !== Number(rows[0].item_id)) {
        if (resolvedItemId) {
          await sql`UPDATE shop_item SET item_id = ${resolvedItemId} WHERE recipe_item_id = ${input.id}`
        } else {
          await sql`DELETE FROM shop_item WHERE recipe_item_id = ${input.id}`
          await sql`
            DELETE FROM shop_item_status sis
            WHERE NOT EXISTS (
              SELECT 1 FROM shop_item si WHERE si.shop_id = sis.shop_id AND si.item_id = sis.item_id
            )
          `
        }
      }

      const logLevel = await getLogLevel(sql, ctx.chef.id)
      if (logLevel === 'verbose') await logChefEvent(sql, ctx.chef.id, ChefEventType.RECIPE_EDITED, { title: rows[0].title, action: 'ingredient updated' })
      return { success: true as const }
    }),

  resolveIngredientLine: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/recipes/resolve-ingredient', tags: ['Recipes'], summary: 'Parse an ingredient line and resolve it to a catalog item', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ line: z.string().min(1) }))
    .output(z.object({
      itemId:      z.coerce.number(),
      itemName:    z.string(),
      variantText: z.string().nullable(),
    }).nullable())
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const [units, items, partRows] = await Promise.all([
        sql<Array<{ id: number; name: string }>>`SELECT id, name FROM unit`,
        sql<Array<{ id: number; name: string }>>`
          SELECT id, name FROM item WHERE (chef_id IS NULL OR chef_id = ${ctx.chef.id}) AND deleted_at IS NULL
        `,
        sql<Array<{ name: string; item_id: number; ingredient_singular_name: string | null }>>`
          SELECT name, item_id, ingredient_singular_name FROM item_part
        `,
      ])
      const catchallItem = items.find(i => i.name === 'Other')
      if (!catchallItem) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Catchall item not found.' })
      const unitNameToId = new Map(units.map(u => [u.name, u.id]))
      const parts = partRows.map(p => ({ name: p.name, itemId: p.item_id, ingredientSingularName: p.ingredient_singular_name }))
      const parsed = parseIngredientLine(input.line.trim(), unitNameToId, items, parts, catchallItem.id)
      if (Number(parsed.itemId) === Number(catchallItem.id)) return null
      const resolved = items.find(i => Number(i.id) === Number(parsed.itemId))
      return resolved ? { itemId: Number(resolved.id), itemName: resolved.name, variantText: parsed.variantText } : null
    }),

  reorderIngredients: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/recipes/{externalUid}/ingredients/reorder', tags: ['Recipes'], summary: 'Reorder ingredients in a recipe', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      externalUid: z.string(),
      ids:         z.array(z.number().int().positive()),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const recipe = await sql<Array<{ id: number }>>`
        SELECT id FROM recipe
        WHERE external_uid = ${input.externalUid}
          AND chef_id = ${ctx.chef.id}
          AND is_deleted = FALSE
      `
      if (recipe.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recipe not found.' })

      await Promise.all(input.ids.map((id, position) =>
        sql`UPDATE recipe_item SET position = ${position} WHERE id = ${id} AND recipe_id = ${recipe[0].id}`
      ))
      return { success: true as const }
    }),

  addDivider: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/recipes/{externalUid}/ingredients/divider', tags: ['Recipes'], summary: 'Add a section divider to a recipe ingredient list', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      externalUid: z.string(),
      label:       z.string(),
    }))
    .output(z.object({ id: z.coerce.number() }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const recipe = await sql<Array<{ id: number; title: string }>>`
        SELECT id, title FROM recipe
        WHERE external_uid = ${input.externalUid}
          AND chef_id = ${ctx.chef.id}
          AND is_deleted = FALSE
      `
      if (recipe.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recipe not found.' })

      const posRow = await sql<Array<{ max: number | null }>>`
        SELECT MAX(position) AS max FROM recipe_item WHERE recipe_id = ${recipe[0].id}
      `
      const position = (posRow[0].max ?? -1) + 1

      const rows = await sql<Array<{ id: number }>>`
        INSERT INTO recipe_item (recipe_id, kind, name, position)
        VALUES (${recipe[0].id}, 'section', ${input.label}, ${position})
        RETURNING id
      `
      const logLevel = await getLogLevel(sql, ctx.chef.id)
      if (logLevel === 'verbose') await logChefEvent(sql, ctx.chef.id, ChefEventType.RECIPE_EDITED, { title: recipe[0].title, action: 'section added' })
      return { id: rows[0].id }
    }),

  updateDivider: protectedProcedure
    .meta({ openapi: { method: 'PATCH', path: '/recipes/ingredients/divider/{id}', tags: ['Recipes'], summary: 'Update a section divider label', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      id:          z.number().int().positive(),
      externalUid: z.string(),
      label:       z.string(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number; title: string }>>`
        SELECT i.id, r.title FROM recipe_item i
        JOIN recipe r ON r.id = i.recipe_id
        WHERE i.id = ${input.id}
          AND i.kind = 'section'
          AND r.external_uid = ${input.externalUid}
          AND r.chef_id = ${ctx.chef.id}
          AND r.is_deleted = FALSE
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Section not found.' })
      await sql`UPDATE recipe_item SET name = ${input.label} WHERE id = ${input.id}`
      const logLevel = await getLogLevel(sql, ctx.chef.id)
      if (logLevel === 'verbose') await logChefEvent(sql, ctx.chef.id, ChefEventType.RECIPE_EDITED, { title: rows[0].title, action: 'section updated' })
      return { success: true as const }
    }),

  deleteIngredient: protectedProcedure
    .meta({ openapi: { method: 'DELETE', path: '/recipes/ingredients/{id}', tags: ['Recipes'], summary: 'Delete a recipe ingredient', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ id: z.number().int().positive(), externalUid: z.string() }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number; title: string; item_id: number | null; kind: string; recipe_id: number }>>`
        SELECT i.id, r.title, i.item_id, i.kind, r.id AS recipe_id FROM recipe_item i
        JOIN recipe r ON r.id = i.recipe_id
        WHERE i.id = ${input.id}
          AND r.external_uid = ${input.externalUid}
          AND r.chef_id = ${ctx.chef.id}
          AND r.is_deleted = FALSE
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Ingredient not found.' })
      await sql`DELETE FROM recipe_item WHERE id = ${input.id}`

      if (rows[0].kind === 'ingredient' && rows[0].item_id) {
        await sql`DELETE FROM shop_item WHERE recipe_item_id = ${input.id}`
        await sql`
          DELETE FROM shop_item_status sis
          WHERE NOT EXISTS (
            SELECT 1 FROM shop_item si WHERE si.shop_id = sis.shop_id AND si.item_id = sis.item_id
          )
        `
      }

      const logLevel = await getLogLevel(sql, ctx.chef.id)
      if (logLevel === 'verbose') await logChefEvent(sql, ctx.chef.id, ChefEventType.RECIPE_EDITED, { title: rows[0].title, action: 'ingredient deleted' })
      return { success: true as const }
    }),

  addStep: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/recipes/{externalUid}/steps', tags: ['Recipes'], summary: 'Add a step to a recipe', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      externalUid: z.string(),
      instruction: z.string().min(1),
      note:        z.string().nullable().optional(),
    }))
    .output(z.object({ id: z.coerce.number() }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const recipe = await sql<Array<{ id: number; title: string }>>`
        SELECT id, title FROM recipe
        WHERE external_uid = ${input.externalUid}
          AND chef_id = ${ctx.chef.id}
          AND is_deleted = FALSE
      `
      if (recipe.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recipe not found.' })

      const posRow = await sql<Array<{ max: number | null }>>`
        SELECT MAX(position) AS max FROM recipe_step WHERE recipe_id = ${recipe[0].id}
      `
      const position = (posRow[0].max ?? -1) + 1

      const rows = await sql<Array<{ id: number }>>`
        INSERT INTO recipe_step (recipe_id, instruction, note, position)
        VALUES (${recipe[0].id}, ${input.instruction}, ${input.note ?? null}, ${position})
        RETURNING id
      `
      const logLevel = await getLogLevel(sql, ctx.chef.id)
      if (logLevel === 'verbose') await logChefEvent(sql, ctx.chef.id, ChefEventType.RECIPE_EDITED, { title: recipe[0].title, action: 'step added' })
      return { id: rows[0].id }
    }),

  addStepSection: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/recipes/{externalUid}/steps/section', tags: ['Recipes'], summary: 'Add a section divider to the steps list', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      externalUid: z.string(),
      label:       z.string(),
    }))
    .output(z.object({ id: z.coerce.number() }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const recipe = await sql<Array<{ id: number; title: string }>>`
        SELECT id, title FROM recipe
        WHERE external_uid = ${input.externalUid}
          AND chef_id = ${ctx.chef.id}
          AND is_deleted = FALSE
      `
      if (recipe.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recipe not found.' })

      const posRow = await sql<Array<{ max: number | null }>>`
        SELECT MAX(position) AS max FROM recipe_step WHERE recipe_id = ${recipe[0].id}
      `
      const position = (posRow[0].max ?? -1) + 1

      const rows = await sql<Array<{ id: number }>>`
        INSERT INTO recipe_step (recipe_id, kind, instruction, position)
        VALUES (${recipe[0].id}, 'section', ${input.label}, ${position})
        RETURNING id
      `
      const logLevel = await getLogLevel(sql, ctx.chef.id)
      if (logLevel === 'verbose') await logChefEvent(sql, ctx.chef.id, ChefEventType.RECIPE_EDITED, { title: recipe[0].title, action: 'step section added' })
      return { id: rows[0].id }
    }),

  updateStep: protectedProcedure
    .meta({ openapi: { method: 'PATCH', path: '/recipes/steps/{id}', tags: ['Recipes'], summary: 'Update a recipe step', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      id:          z.number().int().positive(),
      externalUid: z.string(),
      instruction: z.string().min(1).optional(),
      note:        z.string().nullable().optional(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number; title: string }>>`
        SELECT s.id, r.title FROM recipe_step s
        JOIN recipe r ON r.id = s.recipe_id
        WHERE s.id = ${input.id}
          AND r.external_uid = ${input.externalUid}
          AND r.chef_id = ${ctx.chef.id}
          AND r.is_deleted = FALSE
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Step not found.' })

      await sql`
        UPDATE recipe_step SET
          instruction = COALESCE(${input.instruction ?? null}, instruction),
          note        = CASE WHEN ${input.note !== undefined} THEN ${input.note ?? null} ELSE note END
        WHERE id = ${input.id}
      `
      const logLevel = await getLogLevel(sql, ctx.chef.id)
      if (logLevel === 'verbose') await logChefEvent(sql, ctx.chef.id, ChefEventType.RECIPE_EDITED, { title: rows[0].title, action: 'step updated' })
      return { success: true as const }
    }),

  updateStepSection: protectedProcedure
    .meta({ openapi: { method: 'PATCH', path: '/recipes/steps/section/{id}', tags: ['Recipes'], summary: 'Update a step section label', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      id:          z.number().int().positive(),
      externalUid: z.string(),
      label:       z.string(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number; title: string }>>`
        SELECT s.id, r.title FROM recipe_step s
        JOIN recipe r ON r.id = s.recipe_id
        WHERE s.id = ${input.id}
          AND s.kind = 'section'
          AND r.external_uid = ${input.externalUid}
          AND r.chef_id = ${ctx.chef.id}
          AND r.is_deleted = FALSE
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Section not found.' })
      await sql`UPDATE recipe_step SET instruction = ${input.label} WHERE id = ${input.id}`
      const logLevel = await getLogLevel(sql, ctx.chef.id)
      if (logLevel === 'verbose') await logChefEvent(sql, ctx.chef.id, ChefEventType.RECIPE_EDITED, { title: rows[0].title, action: 'step section updated' })
      return { success: true as const }
    }),

  deleteStep: protectedProcedure
    .meta({ openapi: { method: 'DELETE', path: '/recipes/steps/{id}', tags: ['Recipes'], summary: 'Delete a recipe step', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ id: z.number().int().positive(), externalUid: z.string() }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number; title: string }>>`
        SELECT s.id, r.title FROM recipe_step s
        JOIN recipe r ON r.id = s.recipe_id
        WHERE s.id = ${input.id}
          AND r.external_uid = ${input.externalUid}
          AND r.chef_id = ${ctx.chef.id}
          AND r.is_deleted = FALSE
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Step not found.' })
      await sql`DELETE FROM recipe_step WHERE id = ${input.id}`
      const logLevel = await getLogLevel(sql, ctx.chef.id)
      if (logLevel === 'verbose') await logChefEvent(sql, ctx.chef.id, ChefEventType.RECIPE_EDITED, { title: rows[0].title, action: 'step deleted' })
      return { success: true as const }
    }),

  reorderSteps: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/recipes/{externalUid}/steps/reorder', tags: ['Recipes'], summary: 'Reorder steps in a recipe', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      externalUid: z.string(),
      ids:         z.array(z.number().int().positive()),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const recipe = await sql<Array<{ id: number }>>`
        SELECT id FROM recipe
        WHERE external_uid = ${input.externalUid}
          AND chef_id = ${ctx.chef.id}
          AND is_deleted = FALSE
      `
      if (recipe.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recipe not found.' })

      await Promise.all(input.ids.map((id, position) =>
        sql`UPDATE recipe_step SET position = ${position} WHERE id = ${id} AND recipe_id = ${recipe[0].id}`
      ))
      return { success: true as const }
    }),

  clearImportedLines: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/recipes/{externalUid}/clear-imported', tags: ['Recipes'], summary: 'Clear imported ingredient and step lines from a recipe', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      externalUid:   z.string(),
      ingredientIds: z.array(z.number().int().positive()),
      stepIds:       z.array(z.number().int().positive()),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const recipes = await sql<Array<{ id: number }>>`
        SELECT id FROM recipe
        WHERE external_uid = ${input.externalUid} AND chef_id = ${ctx.chef.id} AND is_deleted = FALSE
      `
      if (recipes.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recipe not found.' })
      const recipeId = recipes[0].id
      if (input.ingredientIds.length > 0)
        await sql`DELETE FROM recipe_item WHERE id = ANY(${input.ingredientIds}::bigint[]) AND recipe_id = ${recipeId}`
      if (input.stepIds.length > 0)
        await sql`DELETE FROM recipe_step WHERE id = ANY(${input.stepIds}::bigint[]) AND recipe_id = ${recipeId}`
      return { success: true as const }
    }),

  importFromReference: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/recipes/{recipeExternalUid}/import', tags: ['Recipes'], summary: 'Import ingredients and steps from a reference', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      recipeExternalUid:    z.string(),
      referenceExternalUid: z.string(),
    }))
    .output(z.object({
      ingredientIds:   z.array(z.coerce.number()),
      ingredientLines: z.array(z.string()).optional(),
      stepIds:         z.array(z.coerce.number()),
    }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()

      const recipes = await sql<Array<{ id: number; title: string }>>`
        SELECT id, title FROM recipe
        WHERE external_uid = ${input.recipeExternalUid} AND chef_id = ${ctx.chef.id} AND is_deleted = FALSE
      `
      if (recipes.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recipe not found.' })
      const { id: recipeId, title: recipeTitle } = recipes[0]

      const refs = await sql<Array<{ id: number; url: string | null; title: string | null; pdf_data: Buffer | null }>>`
        SELECT id, url, title, pdf_data FROM reference
        WHERE external_uid = ${input.referenceExternalUid} AND chef_id = ${ctx.chef.id}
      `
      if (refs.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Reference not found.' })
      const { id: referenceId, url, title: refTitle, pdf_data } = refs[0]
      if (!url && !pdf_data) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Reference has no URL or PDF.' })

      if (!recipeTitle.trim() && refTitle?.trim()) {
        await sql`UPDATE recipe SET title = ${refTitle.trim()} WHERE id = ${recipeId}`
      }

      const { ingredients, steps } = pdf_data
        ? await extractFromPdf(pdf_data)
        : await extractRecipeContent(url!)

      const existingPhotos = await sql<Array<{ id: number }>>`
        SELECT id FROM recipe_photo WHERE recipe_id = ${recipeId} LIMIT 1
      `
      if (existingPhotos.length === 0) {
        const refPhotos = await sql<Array<{ asset_id: number; is_primary: boolean; position: number }>>`
          SELECT asset_id, is_primary, position FROM reference_photo
          WHERE reference_id = ${referenceId}
          ORDER BY position
        `
        for (const p of refPhotos) {
          await sql`
            INSERT INTO recipe_photo (recipe_id, asset_id, is_primary, position)
            VALUES (${recipeId}, ${p.asset_id}, ${p.is_primary}, ${p.position})
          `
        }
      }

      await sql`
        INSERT INTO recipe_reference (recipe_id, reference_id)
        VALUES (${recipeId}, ${referenceId})
        ON CONFLICT (recipe_id, reference_id) DO NOTHING
      `

      if (ingredients.length === 0 && steps.length === 0) return { ingredientIds: [], stepIds: [] }

      const [units, items, partRows] = await Promise.all([
        sql<Array<{ id: number; name: string }>>`SELECT id, name FROM unit`,
        sql<Array<{ id: number; name: string }>>`
          SELECT id, name FROM item
          WHERE (chef_id IS NULL OR chef_id = ${ctx.chef.id}) AND deleted_at IS NULL
        `,
        sql<Array<{ name: string; item_id: number; ingredient_singular_name: string | null }>>`
          SELECT name, item_id, ingredient_singular_name FROM item_part
        `,
      ])
      const unitNameToId = new Map(units.map(u => [u.name, u.id]))
      const parts = partRows.map(p => ({ name: p.name, itemId: p.item_id, ingredientSingularName: p.ingredient_singular_name }))
      const catchallItem = items.find(i => i.name === 'Other')
      if (!catchallItem) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Catchall item "Other" not found in catalog.' })

      const ingPosRow = await sql<Array<{ max: number | null }>>`
        SELECT MAX(position) AS max FROM recipe_item WHERE recipe_id = ${recipeId}
      `
      const baseIngPos = (ingPosRow[0].max ?? -1) + 1
      const insertedIngredients = await Promise.all(
        ingredients.map((line, i) => {
          const p = parseIngredientLine(line, unitNameToId, items, parts, catchallItem.id)
          return sql<Array<{ id: number }>>`
            INSERT INTO recipe_item
              (recipe_id, kind, name, item_id, count, quantity, unit_id, modifier, variant_text, note, reference_line, position)
            VALUES (
              ${recipeId}, ${p.kind}, ${p.name},
              ${p.itemId ?? null}, ${p.count ?? null}, ${p.quantity ?? null},
              ${p.unitId ?? null}, ${p.modifier ?? null}, ${p.variantText ?? null}, ${p.note ?? null}, ${line}, ${baseIngPos + i}
            )
            RETURNING id
          `
        })
      )

      const stepPosRow = await sql<Array<{ max: number | null }>>`
        SELECT MAX(position) AS max FROM recipe_step WHERE recipe_id = ${recipeId}
      `
      const baseStepPos = (stepPosRow[0].max ?? -1) + 1
      const insertedSteps = await Promise.all(
        steps.map((line, i) =>
          sql<Array<{ id: number }>>`
            INSERT INTO recipe_step (recipe_id, kind, instruction, position)
            VALUES (${recipeId}, 'step', ${line}, ${baseStepPos + i})
            RETURNING id
          `
        )
      )

      return {
        ingredientIds: insertedIngredients.map(r => r[0].id),
        ingredientLines: ingredients,
        stepIds: insertedSteps.map(r => r[0].id),
      }
    }),

  removePhoto: protectedProcedure
    .meta({ openapi: { method: 'DELETE', path: '/recipes/photos/{photoId}', tags: ['Recipes'], summary: 'Remove a photo from a recipe', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ photoId: z.number().int() }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ asset_id: number; url: string }>>`
        SELECT rp.asset_id, a.url FROM recipe_photo rp
        JOIN recipe r ON r.id = rp.recipe_id
        JOIN asset a ON a.id = rp.asset_id
        WHERE rp.id = ${input.photoId} AND r.chef_id = ${ctx.chef.id}
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND' })
      const { asset_id, url } = rows[0]
      await sql`DELETE FROM recipe_photo WHERE id = ${input.photoId}`
      try {
        await sql`DELETE FROM asset WHERE id = ${asset_id}`
        await deleteImage(url)
      } catch {
        // asset still referenced elsewhere — leave it
      }
      return { success: true as const }
    }),
})

async function extractRecipeContent(url: string): Promise<{ ingredients: string[]; steps: string[] }> {
  let html: string
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Gourmise/1.0)' },
      signal: AbortSignal.timeout(8000),
    })
    if (res.headers.get('cf-ray')) return { ingredients: [], steps: [] }
    html = await res.text()
  } catch {
    return { ingredients: [], steps: [] }
  }
  return extractFromHtml(html)
}
