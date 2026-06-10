import { initTRPC, TRPCError } from '@trpc/server'
import type { FastifyRequest, FastifyReply } from 'fastify'
import type { OpenApiMeta } from 'trpc-to-openapi'

type CreateFastifyContextOptions = { req: FastifyRequest; res: FastifyReply }
import { getAuth } from '@clerk/fastify'
import { getDb } from '@gourmise/db'
import type { Chef } from './types'

export interface Context {
  userId: string | null
  chef: Chef | null  // null = unauthenticated or not yet provisioned
}

// Framework-agnostic context creator — used by Next.js route handler
export async function createTRPCContext({ userId }: { userId: string | null }): Promise<Context> {
  if (!userId) return { userId: null, chef: null }

  const sql = getDb()
  let rows: Chef[]
  try {
    rows = await sql<Chef[]>`
      SELECT id, external_uid AS "externalUid", handle,
             first_name AS "firstName", last_name AS "lastName",
             email_address AS "emailAddress", is_admin AS "isAdmin"
      FROM chef
      WHERE external_clerk_uid = ${userId}
        AND is_deleted = FALSE
    `
  } catch (err) {
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Database unavailable',
      cause: err,
    })
  }

  return { userId, chef: rows[0] ?? null }
}

// Fastify adapter — used for local dev server
export async function createContext({ req }: CreateFastifyContextOptions): Promise<Context> {
  const { userId } = getAuth(req)
  return createTRPCContext({ userId })
}

const t = initTRPC.context<Context>().meta<OpenApiMeta>().create()

export const router = t.router
export const publicProcedure = t.procedure

export const userProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.userId) {
    throw new TRPCError({ code: 'UNAUTHORIZED' })
  }
  return next({ ctx: { ...ctx, userId: ctx.userId } })
})

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.chef) {
    throw new TRPCError({ code: 'UNAUTHORIZED' })
  }
  return next({ ctx: { ...ctx, chef: ctx.chef } })
})

export const adminProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.chef) {
    throw new TRPCError({ code: 'UNAUTHORIZED' })
  }
  if (!ctx.chef.isAdmin) {
    throw new TRPCError({ code: 'FORBIDDEN' })
  }
  return next({ ctx: { ...ctx, chef: ctx.chef } })
})
