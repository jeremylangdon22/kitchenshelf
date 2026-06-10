import { z } from 'zod'
import type { OpenApiMeta } from 'trpc-to-openapi'
import { TRPCError } from '@trpc/server'
import { router, protectedProcedure, userProcedure } from '../trpc'
import { getDb, ensureChefProvisioned, ChefEventType, logChefEvent } from '@gourmise/db'
import { getLogLevel } from '../lib/log-level'

export const chefRouter = router({
  provisionMe: userProcedure
    .meta({ openapi: { method: 'POST', path: '/chef/provision-me', tags: ['Chef'], summary: 'Provision the current user as a chef', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      emailAddress: z.string().email().meta({ example: 'jane@example.com' }),
      firstName: z.string(),
      lastName:  z.string(),
    }))
    .output(z.object({ status: z.enum(['ok', 'unknown', 'pending']) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      return ensureChefProvisioned(sql, ctx.userId, input.emailAddress, input.firstName, input.lastName)
    }),

  getSettings: protectedProcedure
    .meta({ openapi: { method: 'GET', path: '/chef/settings', tags: ['Chef'], summary: 'Get settings for the current chef', protect: true } } satisfies OpenApiMeta)
    .output(z.record(z.string(), z.string()))
    .query(async ({ ctx }) => {
    const sql = getDb()
    const rows = await sql<Array<{ key: string; value: string }>>`
      SELECT key, value FROM chef_setting WHERE chef_id = ${ctx.chef.id}
    `
    return Object.fromEntries(rows.map(r => [r.key, r.value])) as Record<string, string>
  }),

  getMe: protectedProcedure
    .meta({ openapi: { method: 'GET', path: '/chef/me', tags: ['Chef'], summary: 'Get the current chef profile', protect: true } } satisfies OpenApiMeta)
    .output(z.object({
      handle:        z.string(),
      first_name:    z.string(),
      last_name:     z.string(),
      email_address: z.string(),
      bio:           z.string().nullable(),
      isAdmin:       z.boolean(),
    }))
    .query(async ({ ctx }) => {
    const sql = getDb()
    const rows = await sql<Array<{
      handle: string
      first_name: string
      last_name: string
      email_address: string
      bio: string | null
    }>>`
      SELECT handle, first_name, last_name, email_address, bio
      FROM chef
      WHERE id = ${ctx.chef.id}
    `
    if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND' })
    return { ...rows[0], isAdmin: ctx.chef.isAdmin }
  }),

  updateMe: protectedProcedure
    .meta({ openapi: { method: 'PATCH', path: '/chef/me', tags: ['Chef'], summary: 'Update the current chef profile', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      handle:    z.string().min(1).optional(),
      firstName: z.string().optional(),
      lastName:  z.string().optional(),
      bio:       z.string().nullable().optional(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()

      if (input.handle) {
        const existing = await sql<Array<{ id: number }>>`
          SELECT id FROM chef WHERE handle = ${input.handle} AND id != ${ctx.chef.id}
        `
        if (existing.length > 0) throw new TRPCError({ code: 'CONFLICT', message: 'That handle is already taken.' })
      }

      await sql`
        UPDATE chef SET
          handle     = CASE WHEN ${input.handle !== undefined} THEN ${input.handle ?? null} ELSE handle END,
          first_name = CASE WHEN ${input.firstName !== undefined} THEN ${input.firstName ?? null} ELSE first_name END,
          last_name  = CASE WHEN ${input.lastName !== undefined} THEN ${input.lastName ?? null} ELSE last_name END,
          bio        = CASE WHEN ${input.bio !== undefined} THEN ${input.bio ?? null} ELSE bio END
        WHERE id = ${ctx.chef.id}
      `
      return { success: true as const }
    }),

  listItems: protectedProcedure
    .meta({ openapi: { method: 'GET', path: '/chef/items', tags: ['Chef'], summary: 'List food items visible to the current chef', protect: true } } satisfies OpenApiMeta)
    .output(z.array(z.object({
      id:                      z.coerce.number(),
      catalog_id:              z.coerce.number(),
      catalog_name:            z.string(),
      catalog_parent_name:     z.string(),
      name:                    z.string(),
      is_seeded:               z.boolean(),
      chef_id:                 z.coerce.number().nullable(),
      chef_external_uid:       z.string().nullable(),
      created_at:              z.coerce.string(),
      kind:                    z.string(),
      ingredient_singular_name: z.string().nullable(),
      is_suppressed:           z.boolean().nullable(),
      is_chef_owned:           z.boolean(),
      is_staple:               z.boolean(),
      low_level:               z.string().nullable(),
    })))
    .query(async ({ ctx }) => {
    const sql = getDb()
    return sql<Array<{
      id: number
      catalog_id: number
      catalog_name: string
      catalog_parent_name: string
      name: string
      is_seeded: boolean
      chef_id: number | null
      chef_external_uid: string | null
      created_at: string
      kind: string
      ingredient_singular_name: string | null
      is_suppressed: boolean | null
      is_chef_owned: boolean
      is_staple: boolean
      low_level: string | null
    }>>`
      SELECT
        fi.id, fi.catalog_id,
        sub.name AS catalog_name,
        cat.name AS catalog_parent_name,
        fi.name, fi.is_seeded, fi.chef_id, fi.kind, fi.created_at,
        fi.ingredient_singular_name,
        cfi.is_suppressed,
        COALESCE(fi.chef_id = ${ctx.chef.id}, FALSE) AS is_chef_owned,
        NULL::text AS chef_external_uid,
        COALESCE(pi.is_staple, FALSE) AS is_staple,
        pi.low_level
      FROM item fi
      JOIN catalog sub ON sub.id = fi.catalog_id
      JOIN catalog cat ON cat.id = sub.parent_id
      LEFT JOIN chef_item cfi
        ON cfi.item_id = fi.id AND cfi.chef_id = ${ctx.chef.id}
      LEFT JOIN pantry p
        ON p.chef_id = ${ctx.chef.id} AND p.is_default = TRUE
      LEFT JOIN pantry_item pi
        ON pi.pantry_id = p.id AND pi.item_id = fi.id
      WHERE (fi.chef_id IS NULL OR fi.chef_id = ${ctx.chef.id})
        AND fi.deleted_at IS NULL
      ORDER BY fi.name
    `
  }),

  setItemSuppression: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/chef/items/suppress', tags: ['Chef'], summary: 'Suppress or unsuppress a food item for the current chef', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      itemId:   z.coerce.number().int().positive(),
      suppress: z.boolean(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      await sql`
        INSERT INTO chef_item (chef_id, item_id, is_suppressed)
        VALUES (${ctx.chef.id}, ${input.itemId}, ${input.suppress})
        ON CONFLICT (chef_id, item_id)
        DO UPDATE SET is_suppressed = ${input.suppress}
      `
      const logLevel = await getLogLevel(sql, ctx.chef.id)
      if (logLevel === 'verbose') {
        const itemRows = await sql<Array<{ name: string }>>`SELECT name FROM item WHERE id = ${input.itemId}`
        await logChefEvent(sql, ctx.chef.id, ChefEventType.ITEM_SUPPRESSION_SET, {
          name: itemRows[0]?.name,
          suppressed: input.suppress,
        })
      }
      return { success: true as const }
    }),

  setItemSuppressionBulk: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/chef/items/suppress-bulk', tags: ['Chef'], summary: 'Bulk suppress or unsuppress food items for the current chef', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      itemIds:  z.array(z.coerce.number().int().positive()).min(1),
      suppress: z.boolean(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      await sql`
        INSERT INTO chef_item (chef_id, item_id, is_suppressed)
        SELECT ${ctx.chef.id}, unnest(${input.itemIds}::bigint[]), ${input.suppress}
        ON CONFLICT (chef_id, item_id)
        DO UPDATE SET is_suppressed = ${input.suppress}
      `
      const logLevel = await getLogLevel(sql, ctx.chef.id)
      if (logLevel === 'verbose') {
        await logChefEvent(sql, ctx.chef.id, ChefEventType.ITEM_SUPPRESSION_SET, {
          count: input.itemIds.length,
          suppressed: input.suppress,
        })
      }
      return { success: true as const }
    }),

  createItem: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/chef/items', tags: ['Chef'], summary: 'Create a custom food item for the current chef', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      name:      z.string().min(1),
      catalogId: z.coerce.number().int().positive(),
    }))
    .output(z.object({ id: z.coerce.number(), name: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const existing = await sql`
        SELECT id FROM item WHERE LOWER(name) = LOWER(${input.name}) AND catalog_id = ${input.catalogId} AND chef_id = ${ctx.chef.id}
      `
      if (existing.length > 0) throw new TRPCError({ code: 'CONFLICT', message: 'You already have an item with that name here.' })
      const catalogRows = await sql<Array<{ kind: string }>>`
        SELECT kind FROM catalog WHERE id = ${input.catalogId} AND parent_id IS NOT NULL
      `
      if (catalogRows.length === 0) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid catalog category.' })
      const kind = catalogRows[0].kind
      const rows = await sql<Array<{ id: number; name: string }>>`
        INSERT INTO item (name, catalog_id, chef_id, kind)
        VALUES (${input.name}, ${input.catalogId}, ${ctx.chef.id}, ${kind})
        RETURNING id, name
      `
      await logChefEvent(sql, ctx.chef.id, ChefEventType.ITEM_CREATED, { name: input.name })
      return { id: rows[0].id as number, name: rows[0].name as string }
    }),

  updateItem: protectedProcedure
    .meta({ openapi: { method: 'PATCH', path: '/chef/items/{id}', tags: ['Chef'], summary: 'Update a custom food item', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      id:                     z.coerce.number().int().positive(),
      name:                   z.string().min(1),
      ingredientSingularName: z.string().nullable().optional(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number }>>`
        UPDATE item SET
          name                     = ${input.name},
          ingredient_singular_name = CASE WHEN ${input.ingredientSingularName !== undefined} THEN ${input.ingredientSingularName ?? null} ELSE ingredient_singular_name END,
          updated_at               = NOW()
        WHERE id = ${input.id} AND chef_id = ${ctx.chef.id}
        RETURNING id
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Item not found or not yours.' })
      await logChefEvent(sql, ctx.chef.id, ChefEventType.ITEM_UPDATED, { name: input.name })
      return { success: true as const }
    }),

  setItemStaple: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/chef/items/staple', tags: ['Chef'], summary: 'Mark or unmark a food item as a pantry staple', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      itemId:   z.coerce.number().int().positive(),
      isStaple: z.boolean(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      let pantries = await sql<Array<{ id: number }>>`
        SELECT id FROM pantry WHERE chef_id = ${ctx.chef.id} AND is_default = TRUE
      `
      if (pantries.length === 0) {
        pantries = await sql<Array<{ id: number }>>`
          INSERT INTO pantry (chef_id, name, is_default)
          VALUES (${ctx.chef.id}, 'My Pantry', TRUE)
          RETURNING id
        `
      }
      const pantryId = pantries[0].id
      await sql`
        INSERT INTO pantry_item (pantry_id, item_id, is_staple)
        VALUES (${pantryId}, ${input.itemId}, ${input.isStaple})
        ON CONFLICT (pantry_id, item_id)
        DO UPDATE SET is_staple = ${input.isStaple}
      `
      const itemRows = await sql<Array<{ name: string }>>`SELECT name FROM item WHERE id = ${input.itemId}`
      await logChefEvent(sql, ctx.chef.id, ChefEventType.ITEM_STAPLE_SET, {
        name: itemRows[0]?.name,
        is_staple: input.isStaple,
      })
      return { success: true as const }
    }),

  setItemLow: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/chef/items/low-level', tags: ['Chef'], summary: 'Set the low-level status of a pantry item', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      itemId:   z.coerce.number().int().positive(),
      lowLevel: z.enum(['stocked', 'low', 'out']),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      let pantries = await sql<Array<{ id: number }>>`
        SELECT id FROM pantry WHERE chef_id = ${ctx.chef.id} AND is_default = TRUE
      `
      if (pantries.length === 0) {
        pantries = await sql<Array<{ id: number }>>`
          INSERT INTO pantry (chef_id, name, is_default)
          VALUES (${ctx.chef.id}, 'My Pantry', TRUE)
          RETURNING id
        `
      }
      const pantryId = pantries[0].id
      const dbLevel = input.lowLevel === 'stocked' ? null : input.lowLevel
      await sql`
        INSERT INTO pantry_item (pantry_id, item_id, low_level)
        VALUES (${pantryId}, ${input.itemId}, ${dbLevel})
        ON CONFLICT (pantry_id, item_id)
        DO UPDATE SET low_level = ${dbLevel}
      `
      const logLevel = await getLogLevel(sql, ctx.chef.id)
      if (logLevel === 'verbose') {
        const itemRows = await sql<Array<{ name: string }>>`SELECT name FROM item WHERE id = ${input.itemId}`
        await logChefEvent(sql, ctx.chef.id, ChefEventType.ITEM_LOW_LEVEL_SET, {
          name: itemRows[0]?.name,
          level: input.lowLevel,
        })
      }
      return { success: true as const }
    }),

  deleteItem: protectedProcedure
    .meta({ openapi: { method: 'DELETE', path: '/chef/items/{id}', tags: ['Chef'], summary: 'Delete a custom food item', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ id: z.coerce.number().int().positive() }))
    .output(z.discriminatedUnion('deleted', [
      z.object({
        deleted: z.literal(false),
        recipes: z.array(z.object({ title: z.string(), external_uid: z.string() })),
      }),
      z.object({
        deleted: z.literal(true),
        recipes: z.array(z.object({ title: z.string(), external_uid: z.string() })),
      }),
    ]))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number; name: string }>>`
        SELECT id, name FROM item WHERE id = ${input.id} AND chef_id = ${ctx.chef.id}
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Item not found or not yours.' })
      const anyUsage = await sql<Array<{ id: number }>>`
        SELECT id FROM recipe_item WHERE item_id = ${input.id} LIMIT 1
      `
      if (anyUsage.length > 0) {
        const activeRecipes = await sql<Array<{ title: string; external_uid: string }>>`
          SELECT DISTINCT r.title, r.external_uid
          FROM recipe_item ri
          JOIN recipe r ON r.id = ri.recipe_id
          WHERE ri.item_id = ${input.id}
            AND r.chef_id = ${ctx.chef.id}
            AND r.is_deleted = FALSE
          ORDER BY r.title
        `
        if (activeRecipes.length > 0) return { deleted: false as const, recipes: activeRecipes }
        await sql`UPDATE recipe_item SET item_id = NULL WHERE item_id = ${input.id}`
      }
      await sql`DELETE FROM pantry_item WHERE item_id = ${input.id}`
      await sql`DELETE FROM shop_item WHERE item_id = ${input.id}`
      await sql`DELETE FROM chef_item WHERE item_id = ${input.id}`
      await sql`DELETE FROM item WHERE id = ${input.id} AND chef_id = ${ctx.chef.id}`
      await logChefEvent(sql, ctx.chef.id, ChefEventType.ITEM_DELETED, { name: rows[0].name })
      return { deleted: true as const, recipes: [] as Array<{ title: string; external_uid: string }> }
    }),
})
