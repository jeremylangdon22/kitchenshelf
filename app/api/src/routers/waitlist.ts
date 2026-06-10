import { z } from 'zod'
import type { OpenApiMeta } from 'trpc-to-openapi'
import { router, publicProcedure } from '../trpc'
import { getPublicDb } from '@gourmise/db'
import { TRPCError } from '@trpc/server'

async function verifyTurnstile(token: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) throw new Error('TURNSTILE_SECRET_KEY is not set')

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret, response: token }),
  })
  const data = await res.json() as { success: boolean; 'error-codes'?: string[] }
  if (!data.success) console.error('Turnstile failed:', data['error-codes'])
  return data.success
}

export const waitlistRouter = router({
  join: publicProcedure
    .meta({ openapi: { method: 'POST', path: '/waitlist/join', tags: ['Waitlist'], summary: 'Join the waitlist', protect: false } } satisfies OpenApiMeta)
    .input(
      z.object({
        firstName:      z.string().min(1),
        lastName:       z.string().min(1),
        emailAddress:   z.string().email().meta({ example: 'jane@example.com' }),
        note:           z.string().optional(),
        turnstileToken: z.string(),
      })
    )
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ input }) => {
      const valid = await verifyTurnstile(input.turnstileToken)
      if (!valid) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Bot verification failed. Please try again.',
        })
      }

      const sql = getPublicDb()

      try {
        await sql`
          INSERT INTO waitlist (email_address, first_name, last_name, note)
          VALUES (${input.emailAddress}, ${input.firstName}, ${input.lastName}, ${input.note ?? null})
        `
      } catch (e: unknown) {
        if (typeof e === 'object' && e !== null && 'code' in e && e.code === '23505') {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'This email address is already on the waitlist.',
          })
        }
        throw e
      }

      return { success: true as const }
    }),
})
