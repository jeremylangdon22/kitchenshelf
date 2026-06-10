import type { FastifyInstance } from 'fastify'
import { Webhook } from 'svix'
import { getDb, generateExternalUid, ChefEventType, logChefEvent } from '@gourmise/db'

interface ClerkUserCreatedEvent {
  type: 'user.created'
  data: {
    id: string
    email_addresses: Array<{ email_address: string; id: string }>
    primary_email_address_id: string
    first_name: string | null
    last_name: string | null
  }
}

interface ClerkSessionEvent {
  type: 'session.created' | 'session.ended'
  data: { user_id: string }
}

type ClerkEvent = ClerkUserCreatedEvent | ClerkSessionEvent

export async function registerClerkWebhook(app: FastifyInstance) {
  app.post('/webhooks/clerk', async (req, reply) => {
    const secret = process.env.CLERK_WEBHOOK_SECRET
    if (!secret) {
      return reply.status(500).send({ error: 'Webhook secret not configured' })
    }

    const svixId        = req.headers['svix-id'] as string
    const svixTimestamp = req.headers['svix-timestamp'] as string
    const svixSignature = req.headers['svix-signature'] as string

    if (!svixId || !svixTimestamp || !svixSignature) {
      return reply.status(400).send({ error: 'Missing svix headers' })
    }

    let event: ClerkEvent
    try {
      const wh = new Webhook(secret)
      event = wh.verify(JSON.stringify(req.body), {
        'svix-id': svixId,
        'svix-timestamp': svixTimestamp,
        'svix-signature': svixSignature,
      }) as ClerkEvent
    } catch {
      return reply.status(400).send({ error: 'Invalid webhook signature' })
    }

    if (event.type === 'session.created' || event.type === 'session.ended') {
      const sql = getDb()
      const rows = await sql<Array<{ id: number }>>`
        SELECT id FROM chef WHERE external_clerk_uid = ${event.data.user_id}
      `
      if (rows.length > 0) {
        const eventType = event.type === 'session.created' ? ChefEventType.LOGGED_IN : ChefEventType.LOGGED_OUT
        await logChefEvent(sql, rows[0].id, eventType)
      }
      return reply.status(200).send({ received: true })
    }

    if (event.type !== 'user.created') {
      return reply.status(200).send({ received: true })
    }

    const { id: clerkUid, email_addresses, primary_email_address_id, first_name, last_name } = event.data
    const primaryEmail = email_addresses.find(e => e.id === primary_email_address_id)
    if (!primaryEmail) {
      return reply.status(400).send({ error: 'No primary email address' })
    }

    const sql = getDb()

    // Idempotent — if chef already exists (e.g. from a retry), do nothing
    const existing = await sql`
      SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid}
    `
    if (existing.length > 0) {
      return reply.status(200).send({ received: true })
    }

    const externalUid = generateExternalUid()
    const handle = first_name ? `Chef ${first_name}` : 'Chef'

    // Create chef, default pantry, and default grocery in a single transaction
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await sql.begin(async (tx: any) => {
      const chefRows = await tx`
        INSERT INTO chef (
          external_uid, external_clerk_uid, first_name, last_name,
          handle, email_address, joined_at
        ) VALUES (
          ${externalUid}, ${clerkUid},
          ${first_name ?? ''}, ${last_name ?? ''},
          ${handle}, ${primaryEmail.email_address}, NOW()
        )
        RETURNING id
      `
      const chefId = chefRows[0].id

      const pantryRows = await tx`
        INSERT INTO pantry (chef_id, name, is_default)
        VALUES (${chefId}, 'Home', TRUE)
        RETURNING id
      `
      const pantryId = pantryRows[0].id

      await tx`
        INSERT INTO shop (chef_id, pantry_id, name, is_active)
        VALUES (${chefId}, ${pantryId}, 'My Grocery List', TRUE)
      `
      await logChefEvent(tx, chefId, ChefEventType.ACCOUNT_CREATED)
    })

    return reply.status(200).send({ received: true })
  })
}
