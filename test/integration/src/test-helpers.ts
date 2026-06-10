import { getDb, ensureChefProvisioned } from '@gourmise/db'

const sql = getDb()

export async function provisionTestChef(clerkUid: string, email: string) {
  await sql`
    INSERT INTO waitlist (email_address, first_name, last_name, created_at, activated_at)
    VALUES (${email}, 'Test', 'User', NOW(), NOW())
    ON CONFLICT (email_address) DO NOTHING
  `
  await ensureChefProvisioned(sql, clerkUid, email, 'Test', 'User')
  const rows = await sql<Array<{
    id: number
    externalUid: string
    handle: string
    firstName: string
    lastName: string
    emailAddress: string
    isAdmin: boolean
  }>>`
    SELECT id, external_uid AS "externalUid", handle,
           first_name AS "firstName", last_name AS "lastName",
           email_address AS "emailAddress", is_admin AS "isAdmin"
    FROM chef
    WHERE external_clerk_uid = ${clerkUid}
      AND is_deleted = FALSE
  `
  return rows[0]
}

export async function teardownChef(clerkUid: string) {
  await sql`DELETE FROM shop_item WHERE shop_id IN (SELECT id FROM shop WHERE pantry_id IN (SELECT id FROM pantry WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid})))`
  await sql`DELETE FROM shop_recipe WHERE recipe_id IN (SELECT id FROM recipe WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid}))`
  await sql`DELETE FROM shop WHERE pantry_id IN (SELECT id FROM pantry WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid}))`
  await sql`DELETE FROM recipe_item WHERE recipe_id IN (SELECT id FROM recipe WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid}))`
  await sql`DELETE FROM recipe_step WHERE recipe_id IN (SELECT id FROM recipe WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid}))`
  await sql`DELETE FROM recipe_photo WHERE recipe_id IN (SELECT id FROM recipe WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid}))`
  await sql`DELETE FROM recipe_reference WHERE recipe_id IN (SELECT id FROM recipe WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid}))`
  await sql`DELETE FROM recipe WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid})`
  await sql`DELETE FROM pantry_item WHERE pantry_id IN (SELECT id FROM pantry WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid}))`
  await sql`DELETE FROM pantry WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid})`
  await sql`DELETE FROM reference WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid})`
  await sql`DELETE FROM chef_event WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid})`
  await sql`DELETE FROM chef_setting WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid})`
  await sql`DELETE FROM chef_item WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid})`
  await sql`DELETE FROM item WHERE chef_id IN (SELECT id FROM chef WHERE external_clerk_uid = ${clerkUid})`
  await sql`DELETE FROM chef WHERE external_clerk_uid = ${clerkUid}`
}

export async function teardownWaitlist(email: string) {
  await sql`DELETE FROM waitlist WHERE email_address = ${email}`
}
