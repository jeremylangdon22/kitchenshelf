import { z } from 'zod'
import type { OpenApiMeta } from 'trpc-to-openapi'
import { router, adminProcedure } from '../trpc'
import { getDb, ChefEventType, logChefEvent } from '@gourmise/db'
import { TRPCError } from '@trpc/server'
import { addToClerkAllowlist } from '../lib/clerk'
import { sendInviteEmail } from '../lib/email'

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- used only via z.infer<typeof itemRow>
const itemRow = z.object({
  id: z.coerce.number(),
  catalog_id: z.coerce.number().nullable(),
  catalog_name: z.string().nullable(),
  catalog_parent_name: z.string().nullable(),
  name: z.string(),
  is_seeded: z.boolean(),
  chef_id: z.coerce.number().nullable(),
  chef_external_uid: z.string().nullable(),
  created_at: z.coerce.string(),
  kind: z.string(),
  ingredient_singular_name: z.string().nullable(),
})

const chefRow = z.object({
  id:                 z.coerce.number(),
  external_uid:       z.string(),
  external_clerk_uid: z.string(),
  first_name:         z.string(),
  last_name:          z.string(),
  handle:             z.string(),
  email_address:      z.string(),
  is_admin:           z.boolean(),
  is_deleted:         z.boolean(),
  created_at:         z.coerce.string(),
})

const fullItemRow = itemRow.extend({
  is_suppressed: z.boolean().nullable(),
  is_staple:     z.boolean(),
  is_chef_owned: z.boolean(),
})

export const adminRouter = router({
  checkAccess: adminProcedure
    .meta({ openapi: { method: 'POST', path: '/admin/check-access', tags: ['Admin'], summary: 'Verify admin access', protect: true } } satisfies OpenApiMeta)
    .output(z.object({ ok: z.literal(true) }))
    .mutation(() => ({ ok: true as const })),

  getChef: adminProcedure
    .meta({ openapi: { method: 'GET', path: '/admin/chef', tags: ['Admin'], summary: 'Get a chef by external UID', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ externalUid: z.string() }))
    .output(z.object({
      id:            z.coerce.number(),
      external_uid:  z.string(),
      first_name:    z.string(),
      last_name:     z.string(),
      handle:        z.string(),
      email_address: z.string(),
      is_admin:      z.boolean(),
      is_deleted:    z.boolean(),
      created_at:    z.coerce.string(),
      settings:      z.record(z.string(), z.string()),
    }))
    .query(async ({ input }) => {
      const sql = getDb()
      const rows = await sql<Array<{
        id: number
        external_uid: string
        first_name: string
        last_name: string
        handle: string
        email_address: string
        is_admin: boolean
        is_deleted: boolean
        created_at: string
      }>>`
        SELECT id, external_uid, first_name, last_name, handle, email_address, is_admin, is_deleted, created_at
        FROM chef
        WHERE external_uid = ${input.externalUid}
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Chef not found.' })
      const settings = await sql<Array<{ key: string; value: string }>>`
        SELECT key, value FROM chef_setting WHERE chef_id = ${rows[0].id}
      `
      return { ...rows[0], settings: Object.fromEntries(settings.map(s => [s.key, s.value])) }
    }),

  setChefSetting: adminProcedure
    .meta({ openapi: { method: 'POST', path: '/admin/chef/setting', tags: ['Admin'], summary: 'Set a setting for a chef', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      externalUid: z.string(),
      key:         z.string(),
      value:       z.string(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const chef = await sql<Array<{ id: number }>>`
        SELECT id FROM chef WHERE external_uid = ${input.externalUid}
      `
      if (chef.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Chef not found.' })
      await sql`
        INSERT INTO chef_setting (chef_id, key, value)
        VALUES (${chef[0].id}, ${input.key}, ${input.value})
        ON CONFLICT (chef_id, key)
        DO UPDATE SET value = ${input.value}
      `
      await logChefEvent(sql, chef[0].id, ChefEventType.CHEF_SETTING_SET, {
        key: input.key, value: input.value,
        actor: 'admin', admin_handle: ctx.chef.handle,
      })
      return { success: true as const }
    }),

  listChefEvents: adminProcedure
    .meta({ openapi: { method: 'GET', path: '/admin/chef/events', tags: ['Admin'], summary: 'List events for a chef', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ externalUid: z.string() }))
    .output(z.array(z.object({
      id:         z.coerce.number(),
      event_type: z.string(),
      metadata:   z.record(z.string(), z.unknown()).nullable(),
      created_at: z.coerce.string(),
    })))
    .query(async ({ input }) => {
      const sql = getDb()
      const chefRows = await sql<Array<{ id: number }>>`
        SELECT id FROM chef WHERE external_uid = ${input.externalUid}
      `
      if (chefRows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Chef not found.' })
      return sql<Array<{
        id: number
        event_type: string
        metadata: Record<string, unknown> | null
        created_at: string
      }>>`
        SELECT id, event_type, metadata, created_at
        FROM chef_event
        WHERE chef_id = ${chefRows[0].id}
        ORDER BY created_at DESC
        LIMIT 200
      `
    }),

  listWaitlist: adminProcedure
    .meta({ openapi: { method: 'GET', path: '/admin/waitlist', tags: ['Admin'], summary: 'List all waitlist entries', protect: true } } satisfies OpenApiMeta)
    .output(z.array(z.object({
      id:             z.coerce.number(),
      email_address:  z.string(),
      first_name:     z.string(),
      last_name:      z.string(),
      note:           z.string().nullable(),
      activated_at:   z.coerce.string().nullable(),
      allowlisted_at: z.coerce.string().nullable(),
      invite_sent_at: z.coerce.string().nullable(),
      created_at:     z.coerce.string(),
    })))
    .query(async () => {
    const sql = getDb()
    return sql<Array<{
      id: number
      email_address: string
      first_name: string
      last_name: string
      note: string | null
      activated_at: string | null
      allowlisted_at: string | null
      invite_sent_at: string | null
      created_at: string
    }>>`
      SELECT id, email_address, first_name, last_name, note, activated_at, allowlisted_at, invite_sent_at, created_at
      FROM waitlist
      ORDER BY created_at DESC
    `
  }),

  listItems: adminProcedure
    .meta({ openapi: { method: 'GET', path: '/admin/items', tags: ['Admin'], summary: 'List food items (admin)', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      search: z.string().optional(),
      chefExternalUid: z.string().optional(),
    }))
    .output(z.array(fullItemRow))
    .query(async ({ input }) => {
      const sql = getDb()
      const { search, chefExternalUid } = input

      type ItemRow = z.infer<typeof itemRow> & {
        is_suppressed: boolean | null
        is_staple: boolean
        is_chef_owned: boolean
        chef_external_uid: string | null
      }

      if (chefExternalUid) {
        const chefRows = await sql<Array<{ id: number }>>`
          SELECT id FROM chef WHERE external_uid = ${chefExternalUid}
        `
        if (chefRows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Chef not found.' })

        return sql<ItemRow[]>`
          WITH target_chef AS (
            SELECT id FROM chef WHERE external_uid = ${chefExternalUid}
          )
          SELECT
            fi.id, fi.catalog_id,
            sub.name AS catalog_name,
            cat.name AS catalog_parent_name,
            fi.name, fi.is_seeded, fi.chef_id, fi.kind, fi.created_at,
            fi.ingredient_singular_name,
            cfi.is_suppressed,
            COALESCE(pi.is_staple, FALSE) AS is_staple,
            COALESCE(fi.chef_id = (SELECT id FROM target_chef), FALSE) AS is_chef_owned,
            NULL::text AS chef_external_uid
          FROM item fi
          JOIN catalog sub ON sub.id = fi.catalog_id
          JOIN catalog cat ON cat.id = sub.parent_id
          LEFT JOIN chef_item cfi
            ON cfi.item_id = fi.id
            AND cfi.chef_id = (SELECT id FROM target_chef)
          LEFT JOIN pantry p
            ON p.chef_id = (SELECT id FROM target_chef)
            AND p.is_default = TRUE
          LEFT JOIN pantry_item pi
            ON pi.item_id = fi.id
            AND pi.pantry_id = p.id
          WHERE (fi.chef_id IS NULL OR fi.chef_id = (SELECT id FROM target_chef))
            AND fi.deleted_at IS NULL
          ORDER BY fi.name
        `
      }

      if (search) {
        return sql<ItemRow[]>`
          SELECT
            fi.id, fi.catalog_id,
            sub.name AS catalog_name,
            cat.name AS catalog_parent_name,
            fi.name, fi.is_seeded, fi.chef_id, fi.kind, fi.created_at,
            fi.ingredient_singular_name,
            NULL::boolean AS is_suppressed, FALSE AS is_staple, FALSE AS is_chef_owned, NULL::text AS chef_external_uid
          FROM item fi
          JOIN catalog sub ON sub.id = fi.catalog_id
          JOIN catalog cat ON cat.id = sub.parent_id
          WHERE fi.chef_id IS NULL
            AND fi.deleted_at IS NULL
            AND fi.name ILIKE ${'%' + search + '%'}
          ORDER BY fi.name
          LIMIT 100
        `
      }

      return sql<ItemRow[]>`
        SELECT
          fi.id, fi.catalog_id,
          sub.name AS catalog_name,
          cat.name AS catalog_parent_name,
          fi.name, fi.is_seeded, fi.chef_id, fi.kind, fi.created_at,
          fi.ingredient_singular_name,
          NULL::boolean AS is_suppressed, FALSE AS is_staple, FALSE AS is_chef_owned, NULL::text AS chef_external_uid
        FROM item fi
        JOIN catalog sub ON sub.id = fi.catalog_id
        JOIN catalog cat ON cat.id = sub.parent_id
        WHERE fi.chef_id IS NULL
          AND fi.deleted_at IS NULL
        ORDER BY fi.name
      `
    }),

  createItem: adminProcedure
    .meta({ openapi: { method: 'POST', path: '/admin/items', tags: ['Admin'], summary: 'Create a food item (admin)', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      name:            z.string().min(1),
      catalogId:       z.coerce.number().int().positive().optional(),
      chefExternalUid: z.string().optional(),
    }))
    .output(z.object({ id: z.coerce.number() }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      let chefId: number | null = null
      if (input.chefExternalUid) {
        const chefs = await sql<Array<{ id: number }>>`
          SELECT id FROM chef WHERE external_uid = ${input.chefExternalUid}
        `
        if (chefs.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Chef not found.' })
        chefId = chefs[0].id
      }

      let path: string[] = []
      let kind = 'food'
      if (input.catalogId) {
        const catalogRows = await sql<Array<{ name: string; parent_id: number | null; kind: string }>>`
          SELECT name, parent_id, kind FROM catalog WHERE id = ${input.catalogId} AND parent_id IS NOT NULL
        `
        if (catalogRows.length === 0) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid catalog category.' })
        const sub = catalogRows[0]
        kind = sub.kind
        const parentRows = await sql<Array<{ name: string }>>`
          SELECT name FROM catalog WHERE id = ${sub.parent_id}
        `
        if (parentRows.length) path = [parentRows[0].name, sub.name]
      }

      const rows = await sql`
        INSERT INTO item (name, catalog_id, chef_id, kind)
        VALUES (${input.name}, ${input.catalogId ?? null}, ${chefId}, ${kind})
        RETURNING id
      `
      if (chefId) {
        await logChefEvent(sql, chefId, ChefEventType.ITEM_CREATED, {
          item_id: rows[0].id as number,
          name: input.name,
          ...(path.length ? { path } : {}),
          actor: 'admin', admin_handle: ctx.chef.handle,
        })
      }
      return { id: rows[0].id as number }
    }),

  updateItem: adminProcedure
    .meta({ openapi: { method: 'PATCH', path: '/admin/items/{id}', tags: ['Admin'], summary: 'Update a food item (admin)', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      id:                     z.coerce.number().int().positive(),
      name:                   z.string().min(1).optional(),
      chefExternalUid:        z.string().optional(),
      ingredientSingularName: z.string().nullable().optional(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()

      const existing = await sql<Array<{ id: number; chef_id: number | null; is_seeded: boolean }>>`
        SELECT id, chef_id, is_seeded FROM item WHERE id = ${input.id}
      `
      if (existing.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Item not found.' })
      }

      const item = existing[0]

      if (input.chefExternalUid) {
        const chefs = await sql<Array<{ id: number }>>`
          SELECT id FROM chef WHERE external_uid = ${input.chefExternalUid}
        `
        if (chefs.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Chef not found.' })
        if (item.chef_id !== chefs[0].id) throw new TRPCError({ code: 'FORBIDDEN', message: 'Cannot edit another chef\'s item.' })
      } else {
        if (item.is_seeded && input.name) throw new TRPCError({ code: 'FORBIDDEN', message: 'Cannot rename seeded items.' })
      }

      await sql`
        UPDATE item SET
          name                     = COALESCE(${input.name ?? null}, name),
          ingredient_singular_name = CASE WHEN ${input.ingredientSingularName !== undefined} THEN ${input.ingredientSingularName ?? null} ELSE ingredient_singular_name END,
          updated_at               = NOW()
        WHERE id = ${input.id}
      `

      if (item.chef_id) {
        await logChefEvent(sql, item.chef_id, ChefEventType.ITEM_UPDATED, {
          item_id: input.id,
          actor: 'admin', admin_handle: ctx.chef.handle,
        })
      }

      return { success: true as const }
    }),

  listChefs: adminProcedure
    .meta({ openapi: { method: 'GET', path: '/admin/chefs', tags: ['Admin'], summary: 'List all chefs', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ search: z.string().optional() }))
    .output(z.array(chefRow))
    .query(async ({ input }) => {
      const sql = getDb()
      const { search } = input

      if (search) {
        return sql<Array<{
          id: number
          external_uid: string
          external_clerk_uid: string
          first_name: string
          last_name: string
          handle: string
          email_address: string
          is_admin: boolean
          is_deleted: boolean
          created_at: string
        }>>`
          SELECT id, external_uid, external_clerk_uid, first_name, last_name, handle, email_address, is_admin, is_deleted, created_at
          FROM chef
          WHERE external_uid ILIKE ${'%' + search + '%'}
             OR external_clerk_uid ILIKE ${'%' + search + '%'}
             OR handle ILIKE ${'%' + search + '%'}
             OR email_address ILIKE ${'%' + search + '%'}
             OR first_name ILIKE ${'%' + search + '%'}
             OR last_name ILIKE ${'%' + search + '%'}
          ORDER BY created_at DESC
        `
      }

      return sql<Array<{
        id: number
        external_uid: string
        external_clerk_uid: string
        first_name: string
        last_name: string
        handle: string
        email_address: string
        is_admin: boolean
        is_deleted: boolean
        created_at: string
      }>>`
        SELECT id, external_uid, external_clerk_uid, first_name, last_name, handle, email_address, is_admin, is_deleted, created_at
        FROM chef
        ORDER BY created_at DESC
      `
    }),

  deleteItem: adminProcedure
    .meta({ openapi: { method: 'DELETE', path: '/admin/items/{id}', tags: ['Admin'], summary: 'Delete a food item (admin)', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ id: z.coerce.number().int().positive() }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number; name: string; catalog_id: number | null; chef_id: number | null; is_seeded: boolean }>>`
        SELECT id, name, catalog_id, chef_id, is_seeded FROM item WHERE id = ${input.id}
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Item not found.' })
      if (rows[0].is_seeded) throw new TRPCError({ code: 'FORBIDDEN', message: 'Cannot delete seeded items.' })
      const { chef_id: chefId, name, catalog_id: catalogId } = rows[0]

      const path: string[] = []
      if (catalogId) {
        const subRows = await sql<Array<{ name: string; parent_id: number | null }>>`
          SELECT name, parent_id FROM catalog WHERE id = ${catalogId}
        `
        if (subRows.length) {
          if (subRows[0].parent_id) {
            const catRows = await sql<Array<{ name: string }>>`
              SELECT name FROM catalog WHERE id = ${subRows[0].parent_id}
            `
            if (catRows.length) path.push(catRows[0].name)
          }
          path.push(subRows[0].name)
        }
      }

      const inUse = await sql<Array<{ count: string }>>`
        SELECT COUNT(*) AS count FROM recipe_item WHERE item_id = ${input.id}
      `
      if (Number(inUse[0].count) > 0)
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: `"${name}" is used in ${inUse[0].count} ingredient(s) and cannot be deleted.` })

      await sql`DELETE FROM chef_item WHERE item_id = ${input.id}`
      await sql`DELETE FROM item WHERE id = ${input.id}`
      if (chefId) {
        await logChefEvent(sql, chefId, ChefEventType.ITEM_DELETED, {
          item_id: input.id,
          name,
          ...(path.length ? { path } : {}),
          actor: 'admin', admin_handle: ctx.chef.handle,
        })
      }
      return { success: true as const }
    }),

  listChefItemUsage: adminProcedure
    .meta({ openapi: { method: 'GET', path: '/admin/items/chef-usage', tags: ['Admin'], summary: 'List chef-owned food items with usage counts', protect: true } } satisfies OpenApiMeta)
    .output(z.array(z.object({
      name:                z.string(),
      catalog_id:          z.coerce.number().nullable(),
      catalog_name:        z.string().nullable(),
      catalog_parent_name: z.string().nullable(),
      chef_count:          z.coerce.number(),
      chefs:               z.array(z.object({
        external_uid: z.string(),
        handle:       z.string(),
        first_name:   z.string(),
        last_name:    z.string(),
      })),
    })))
    .query(async () => {
    const sql = getDb()
    return sql<Array<{
      name: string
      catalog_id: number | null
      catalog_name: string | null
      catalog_parent_name: string | null
      chef_count: number
      chefs: Array<{ external_uid: string; handle: string; first_name: string; last_name: string }>
    }>>`
      SELECT
        fi.name,
        fi.catalog_id,
        sub.name AS catalog_name,
        cat.name AS catalog_parent_name,
        COUNT(DISTINCT fi.chef_id)::int AS chef_count,
        json_agg(json_build_object(
          'external_uid', c.external_uid,
          'handle',       c.handle,
          'first_name',   c.first_name,
          'last_name',    c.last_name
        ) ORDER BY c.handle) AS chefs
      FROM item fi
      JOIN catalog sub ON sub.id = fi.catalog_id
      JOIN catalog cat ON cat.id = sub.parent_id
      JOIN chef c ON c.id = fi.chef_id
      WHERE fi.chef_id IS NOT NULL
        AND fi.deleted_at IS NULL
      GROUP BY fi.name, fi.catalog_id, sub.name, cat.name
      ORDER BY chef_count DESC, fi.name
    `
  }),

  listItemSuppressions: adminProcedure
    .meta({ openapi: { method: 'GET', path: '/admin/items/suppressions', tags: ['Admin'], summary: 'List suppressed food items by chef', protect: true } } satisfies OpenApiMeta)
    .output(z.array(z.object({
      name:                z.string(),
      catalog_id:          z.coerce.number().nullable(),
      catalog_name:        z.string().nullable(),
      catalog_parent_name: z.string().nullable(),
      chef_count:          z.coerce.number(),
      chefs:               z.array(z.object({
        external_uid: z.string(),
        handle:       z.string(),
      })),
    })))
    .query(async () => {
    const sql = getDb()
    return sql<Array<{
      name: string
      catalog_id: number | null
      catalog_name: string | null
      catalog_parent_name: string | null
      chef_count: number
      chefs: Array<{ external_uid: string; handle: string }>
    }>>`
      SELECT
        fi.name,
        fi.catalog_id,
        sub.name AS catalog_name,
        cat.name AS catalog_parent_name,
        COUNT(*)::int AS chef_count,
        json_agg(json_build_object(
          'external_uid', c.external_uid,
          'handle',       c.handle
        ) ORDER BY c.handle) AS chefs
      FROM chef_item cfi
      JOIN item fi ON fi.id = cfi.item_id
      JOIN catalog sub ON sub.id = fi.catalog_id
      JOIN catalog cat ON cat.id = sub.parent_id
      JOIN chef c ON c.id = cfi.chef_id
      WHERE cfi.is_suppressed = true
      GROUP BY fi.name, fi.catalog_id, sub.name, cat.name
      ORDER BY chef_count DESC, fi.name
    `
  }),

  setItemSuppressionBulk: adminProcedure
    .meta({ openapi: { method: 'POST', path: '/admin/items/suppress-bulk', tags: ['Admin'], summary: 'Bulk suppress or unsuppress items for a chef (admin)', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      chefExternalUid: z.string(),
      itemIds:         z.array(z.coerce.number().int().positive()).min(1),
      suppress:        z.boolean(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const chefs = await sql<Array<{ id: number }>>`
        SELECT id FROM chef WHERE external_uid = ${input.chefExternalUid}
      `
      if (chefs.length === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Chef not found.' })
      await sql`
        INSERT INTO chef_item (chef_id, item_id, is_suppressed)
        SELECT ${chefs[0].id}, unnest(${input.itemIds}::bigint[]), ${input.suppress}
        ON CONFLICT (chef_id, item_id)
        DO UPDATE SET is_suppressed = ${input.suppress}
      `
      await logChefEvent(sql, chefs[0].id, ChefEventType.ITEM_SUPPRESSION_SET, {
        count: input.itemIds.length, suppressed: input.suppress,
        actor: 'admin', admin_handle: ctx.chef.handle,
      })
      return { success: true as const }
    }),

  setItemSuppression: adminProcedure
    .meta({ openapi: { method: 'POST', path: '/admin/items/suppress', tags: ['Admin'], summary: 'Suppress or unsuppress an item for a chef (admin)', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      chefExternalUid: z.string(),
      itemId:          z.coerce.number().int().positive(),
      suppress:        z.boolean(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const chefs = await sql<Array<{ id: number }>>`
        SELECT id FROM chef WHERE external_uid = ${input.chefExternalUid}
      `
      if (chefs.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Chef not found.' })
      }
      await sql`
        INSERT INTO chef_item (chef_id, item_id, is_suppressed)
        VALUES (${chefs[0].id}, ${input.itemId}, ${input.suppress})
        ON CONFLICT (chef_id, item_id)
        DO UPDATE SET is_suppressed = ${input.suppress}
      `
      const itemRows = await sql<Array<{ name: string }>>`SELECT name FROM item WHERE id = ${input.itemId}`
      await logChefEvent(sql, chefs[0].id, ChefEventType.ITEM_SUPPRESSION_SET, {
        name: itemRows[0]?.name, suppressed: input.suppress,
        actor: 'admin', admin_handle: ctx.chef.handle,
      })
      return { success: true as const }
    }),

  activateWaitlist: adminProcedure
    .meta({ openapi: { method: 'POST', path: '/admin/waitlist/activate', tags: ['Admin'], summary: 'Activate a waitlist entry', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ waitlistId: z.coerce.number().int().positive() }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ input }) => {
      const sql = getDb()

      const rows = await sql`
        SELECT id, email_address, activated_at
        FROM waitlist
        WHERE id = ${input.waitlistId}
      `
      if (rows.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Waitlist entry not found.' })
      }

      const entry = rows[0]
      if (entry.activated_at) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Already activated.' })
      }

      await sql`
        UPDATE waitlist
        SET activated_at = NOW()
        WHERE id = ${input.waitlistId}
      `

      return { success: true as const }
    }),

  addToClerkAllowlist: adminProcedure
    .meta({ openapi: { method: 'POST', path: '/admin/waitlist/allowlist', tags: ['Admin'], summary: 'Add a waitlist entry to the Clerk allowlist', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ waitlistId: z.coerce.number().int().positive() }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ input }) => {
      const sql = getDb()

      const rows = await sql`
        SELECT id, email_address, activated_at, allowlisted_at
        FROM waitlist
        WHERE id = ${input.waitlistId}
      `
      if (rows.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Waitlist entry not found.' })
      }

      const entry = rows[0]
      if (!entry.activated_at) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Entry must be activated before adding to allowlist.' })
      }
      if (entry.allowlisted_at) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Already added to allowlist.' })
      }

      await addToClerkAllowlist(entry.email_address)

      await sql`
        UPDATE waitlist
        SET allowlisted_at = NOW()
        WHERE id = ${input.waitlistId}
      `

      return { success: true as const }
    }),

  sendWaitlistInvite: adminProcedure
    .meta({ openapi: { method: 'POST', path: '/admin/waitlist/invite', tags: ['Admin'], summary: 'Send an invite email to a waitlist entry', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ waitlistId: z.coerce.number().int().positive() }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ input }) => {
      const sql = getDb()

      const rows = await sql`
        SELECT id, email_address, first_name, activated_at, invite_sent_at
        FROM waitlist
        WHERE id = ${input.waitlistId}
      `
      if (rows.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Waitlist entry not found.' })
      }

      const entry = rows[0]
      if (!entry.activated_at) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Entry must be activated before sending an invite.' })
      }
      if (entry.invite_sent_at) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invite already sent.' })
      }

      await sendInviteEmail(entry.first_name, entry.email_address)

      await sql`
        UPDATE waitlist
        SET invite_sent_at = NOW()
        WHERE id = ${input.waitlistId}
      `

      return { success: true as const }
    }),
})
