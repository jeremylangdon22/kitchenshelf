import { generateExternalUid } from './uid'
import { ChefEventType, logChefEvent } from './events'
import { CHEF_SETTINGS } from './settings'

export type ProvisionResult =
  | { status: 'ok' }
  | { status: 'unknown' }
  | { status: 'pending' }

export async function ensureChefProvisioned(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sql: any,
  userId: string,
  email: string,
  firstName: string,
  lastName: string,
): Promise<ProvisionResult> {
  const existing = await sql`SELECT id FROM chef WHERE external_clerk_uid = ${userId}`
  if (existing.length > 0) return { status: 'ok' }

  const waitlistRow = await sql`
    SELECT id, activated_at FROM public.waitlist
    WHERE email_address = ${email}
  `
  if (waitlistRow.length === 0) return { status: 'unknown' }
  if (!waitlistRow[0].activated_at) return { status: 'pending' }

  const externalUid = generateExternalUid()
  const handle = firstName ? `Chef ${firstName}` : 'Chef'

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await sql.begin(async (tx: any) => {
    const chefRows = await tx`
      INSERT INTO chef (
        external_uid, external_clerk_uid, first_name, last_name,
        handle, email_address, joined_at
      ) VALUES (
        ${externalUid}, ${userId},
        ${firstName}, ${lastName},
        ${handle}, ${email}, NOW()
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
    for (const setting of CHEF_SETTINGS) {
      await tx`
        INSERT INTO chef_setting (chef_id, key, value)
        VALUES (${chefId}, ${setting.key}, ${setting.default})
        ON CONFLICT DO NOTHING
      `
    }
    await logChefEvent(tx, chefId, ChefEventType.ACCOUNT_CREATED)
  })

  return { status: 'ok' }
}
