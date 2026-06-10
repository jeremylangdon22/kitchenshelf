import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { getDb } from '@gourmise/db'
import { makeProtectedCaller } from './trpc-caller'
import { provisionTestChef, teardownChef, teardownWaitlist } from './test-helpers'

const sql = getDb()
const TEST_CLERK_UID = 'test_clerk_uid_trpc_reference'
const TEST_EMAIL = 'trpc-reference@gourmise.test'

let chef: Awaited<ReturnType<typeof provisionTestChef>>

beforeEach(async () => {
  chef = await provisionTestChef(TEST_CLERK_UID, TEST_EMAIL)
})

afterEach(async () => {
  await teardownChef(TEST_CLERK_UID)
  await teardownWaitlist(TEST_EMAIL)
})

describe('reference.list (protectedProcedure)', () => {
  it('returns an empty array for a new chef with no references', async () => {
    const caller = makeProtectedCaller(chef)
    const result = await caller.reference.list()
    expect(result).toEqual([])
  })
})

describe('reference.create (protectedProcedure)', () => {
  it('strips query string and fragment from url, preserves original as source_url', async () => {
    const caller = makeProtectedCaller(chef)
    const raw = 'https://www.seriouseats.com/recipe?utm_source=email&ref=twitter#section'
    await caller.reference.create({ sourceUrl: raw, title: 'Test' })
    const refs = await caller.reference.list()
    expect(refs).toHaveLength(1)
    expect(refs[0].url).toBe('https://www.seriouseats.com/recipe')
    expect(refs[0].source_url).toBe(raw)
  })

  it('stores matching url and source_url when no query string or fragment', async () => {
    const caller = makeProtectedCaller(chef)
    const clean = 'https://www.seriouseats.com/bolognese'
    await caller.reference.create({ sourceUrl: clean })
    const refs = await caller.reference.list()
    expect(refs).toHaveLength(1)
    expect(refs[0].url).toBe(clean)
    expect(refs[0].source_url).toBe(clean)
  })

  it('writes a reference_saved event with title and clean url', async () => {
    const caller = makeProtectedCaller(chef)
    await caller.reference.create({ sourceUrl: 'https://www.seriouseats.com/bolognese?ref=email', title: 'Bolognese' })
    const events = await sql<Array<{ event_type: string; metadata: Record<string, unknown> }>>`
      SELECT event_type, metadata FROM chef_event
      WHERE chef_id = ${chef.id} AND event_type = 'reference_saved'
    `
    expect(events).toHaveLength(1)
    expect(events[0].metadata.title).toBe('Bolognese')
    expect(events[0].metadata.url).toBe('https://www.seriouseats.com/bolognese')
  })
})

describe('asset FK protection', () => {
  it('blocks deleting an asset referenced by reference_photo', async () => {
    const [asset] = await sql<Array<{ id: number }>>`
      INSERT INTO asset (url, mime_type) VALUES ('https://example.com/ref-photo.jpg', 'image/jpeg') RETURNING id
    `
    const [ref] = await sql<Array<{ id: number }>>`
      INSERT INTO reference (external_uid, chef_id, url) VALUES ('test-asset-fk-ref', ${chef.id}, 'https://example.com') RETURNING id
    `
    try {
      await sql`INSERT INTO reference_photo (reference_id, asset_id, is_primary, position) VALUES (${ref.id}, ${asset.id}, true, 0)`
      await expect(sql`DELETE FROM asset WHERE id = ${asset.id}`).rejects.toThrow()
    } finally {
      await sql`DELETE FROM reference_photo WHERE asset_id = ${asset.id}`
      await sql`DELETE FROM reference WHERE id = ${ref.id}`
      await sql`DELETE FROM asset WHERE id = ${asset.id}`
    }
  })

  it('blocks deleting an asset referenced by recipe_photo', async () => {
    const caller = makeProtectedCaller(chef)
    const { externalUid } = await caller.recipe.create({ title: 'Asset FK Test Recipe' })
    const [recipe] = await sql<Array<{ id: number }>>`SELECT id FROM recipe WHERE external_uid = ${externalUid}`
    const [asset] = await sql<Array<{ id: number }>>`
      INSERT INTO asset (url, mime_type) VALUES ('https://example.com/recipe-photo.jpg', 'image/jpeg') RETURNING id
    `
    try {
      await sql`INSERT INTO recipe_photo (recipe_id, asset_id, is_primary, position) VALUES (${recipe.id}, ${asset.id}, true, 0)`
      await expect(sql`DELETE FROM asset WHERE id = ${asset.id}`).rejects.toThrow()
    } finally {
      await sql`DELETE FROM recipe_photo WHERE asset_id = ${asset.id}`
      await sql`DELETE FROM recipe WHERE id = ${recipe.id}`
      await sql`DELETE FROM asset WHERE id = ${asset.id}`
    }
  })

  it('allows deleting an asset once all photo references are removed', async () => {
    const [asset] = await sql<Array<{ id: number }>>`
      INSERT INTO asset (url, mime_type) VALUES ('https://example.com/orphan-photo.jpg', 'image/jpeg') RETURNING id
    `
    const [ref] = await sql<Array<{ id: number }>>`
      INSERT INTO reference (external_uid, chef_id, url) VALUES ('test-asset-fk-orphan', ${chef.id}, 'https://example.com') RETURNING id
    `
    await sql`INSERT INTO reference_photo (reference_id, asset_id, is_primary, position) VALUES (${ref.id}, ${asset.id}, true, 0)`
    await sql`DELETE FROM reference_photo WHERE asset_id = ${asset.id}`
    await sql`DELETE FROM asset WHERE id = ${asset.id}`
    await sql`DELETE FROM reference WHERE id = ${ref.id}`
    const remaining = await sql<Array<{ id: number }>>`SELECT id FROM asset WHERE id = ${asset.id}`
    expect(remaining).toHaveLength(0)
  })
})

describe('reference.getPdf (protectedProcedure)', () => {
  it('returns pdf data for a reference with an attached PDF', async () => {
    const caller = makeProtectedCaller(chef)
    const { externalUid } = await caller.reference.create({ sourceUrl: 'https://example.com/cookbook', title: 'Test' })
    const pdfData = Buffer.from('%PDF-1.4 fake pdf content')
    await sql`
      UPDATE reference SET pdf_filename = 'test.pdf', pdf_data = ${pdfData}, pdf_added_at = NOW()
      WHERE external_uid = ${externalUid} AND chef_id = ${chef.id}
    `
    const result = await caller.reference.getPdf({ externalUid })
    expect(result.pdfFilename).toBe('test.pdf')
    expect(Buffer.from(result.pdfBase64, 'base64')).toEqual(pdfData)
  })

  it('throws NOT_FOUND when no PDF is attached', async () => {
    const caller = makeProtectedCaller(chef)
    const { externalUid } = await caller.reference.create({ sourceUrl: 'https://example.com/no-pdf', title: 'No PDF' })
    await expect(caller.reference.getPdf({ externalUid })).rejects.toThrow()
  })

  it('throws NOT_FOUND when the reference belongs to a different chef', async () => {
    const otherChef = await provisionTestChef('test_clerk_uid_other_pdf', 'other-pdf@gourmise.test')
    try {
      const otherCaller = makeProtectedCaller(otherChef)
      const { externalUid } = await otherCaller.reference.create({ sourceUrl: 'https://example.com/other', title: 'Other' })
      const pdfData = Buffer.from('%PDF-1.4 fake')
      await sql`
        UPDATE reference SET pdf_filename = 'other.pdf', pdf_data = ${pdfData}, pdf_added_at = NOW()
        WHERE external_uid = ${externalUid}
      `
      const caller = makeProtectedCaller(chef)
      await expect(caller.reference.getPdf({ externalUid })).rejects.toThrow()
    } finally {
      await teardownChef('test_clerk_uid_other_pdf')
      await teardownWaitlist('other-pdf@gourmise.test')
    }
  })
})

describe('reference.delete (protectedProcedure)', () => {
  it('writes a reference_deleted event with title and url', async () => {
    const caller = makeProtectedCaller(chef)
    const { externalUid } = await caller.reference.create({ sourceUrl: 'https://www.seriouseats.com/bolognese', title: 'Bolognese' })
    await caller.reference.delete({ externalUid })
    const events = await sql<Array<{ event_type: string; metadata: Record<string, unknown> }>>`
      SELECT event_type, metadata FROM chef_event
      WHERE chef_id = ${chef.id} AND event_type = 'reference_deleted'
    `
    expect(events).toHaveLength(1)
    expect(events[0].metadata.title).toBe('Bolognese')
    expect(events[0].metadata.url).toBe('https://www.seriouseats.com/bolognese')
  })
})
