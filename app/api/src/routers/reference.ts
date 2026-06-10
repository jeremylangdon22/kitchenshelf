import { z } from 'zod'
import type { OpenApiMeta } from 'trpc-to-openapi'
import { TRPCError } from '@trpc/server'
import { router, protectedProcedure } from '../trpc'
import { getDb, generateExternalUid, logChefEvent, ChefEventType } from '@gourmise/db'
import { extractImagesFromPdf } from '@gourmise/ingest'
import { uploadImage, deleteImage, cloudinaryFolder } from '../lib/cloudinary'

function toUrl(sourceUrl: string): string {
  try {
    const u = new URL(sourceUrl)
    u.search = ''
    u.hash = ''
    return u.toString()
  } catch {
    return sourceUrl
  }
}

function titleFromSlug(url: string): string | null {
  try {
    const slug = new URL(url).pathname.split('/').filter(Boolean).pop()
    if (!slug) return null
    return slug
      .replace(/[-_]/g, ' ')
      .replace(/\.[^.]+$/, '') // strip file extension if present
      .replace(/\b\w/g, c => c.toUpperCase())
  } catch {
    return null
  }
}

async function fetchOgImageWithCredit(url: string): Promise<{ imageUrl: string; credit: string | null } | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Gourmise/1.0)' },
      signal: AbortSignal.timeout(5000),
    })
    if (res.headers.get('cf-ray')) return null
    const html = await res.text()
    const og = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
            ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)
    const imageUrl = og?.[1]?.trim() ?? null
    if (!imageUrl) return null

    const creditPatterns = [
      /data-credit=["']([^"']{5,200})["']/i,
      /<figcaption[^>]*>([^<]*(?:photo|styling|credit|photograph)[^<]*)<\/figcaption>/i,
      /class=["'][^"']*(?:photo-credit|image-credit|photographer)[^"']*["'][^>]*>([^<]{5,200})<\//i,
    ]
    let credit: string | null = null
    for (const pattern of creditPatterns) {
      const m = html.match(pattern)
      if (m?.[1]?.trim()) { credit = m[1].trim().replace(/\s+/g, ' '); break }
    }

    return { imageUrl, credit }
  } catch {
    return null
  }
}

async function fetchPageTitle(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Gourmise/1.0)' },
      signal: AbortSignal.timeout(5000),
    })
    if (res.headers.get('cf-ray')) return titleFromSlug(url)
    const html = await res.text()
    const og    = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
                ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)
    const title = html.match(/<title[^>]*>([^<]+)<\/title>/i)
    const candidate = (og?.[1] ?? title?.[1] ?? '').trim().replace(/\s+/g, ' ')
    if (candidate) return candidate
  } catch {
    // fall through to slug
  }
  return titleFromSlug(url)
}

export const referenceRouter = router({
  list: protectedProcedure
    .meta({ openapi: { method: 'GET', path: '/references', tags: ['References'], summary: 'List all references for the current chef', protect: true } } satisfies OpenApiMeta)
    .output(z.array(z.object({
      external_uid: z.string(),
      url:          z.string().nullable(),
      source_url:   z.string().nullable(),
      title:        z.string().nullable(),
      pdf_filename: z.string().nullable(),
      actioned_at:  z.coerce.string().nullable(),
      created_at:   z.coerce.string(),
      photos:       z.array(z.object({
        id:         z.coerce.number(),
        url:        z.string(),
        is_primary: z.boolean(),
        credit:     z.string().nullable(),
      })),
    })))
    .query(async ({ ctx }) => {
    const sql = getDb()
    const refs = await sql<Array<{
      id: string
      external_uid: string
      url: string | null
      source_url: string | null
      title: string | null
      pdf_filename: string | null
      actioned_at: string | null
      created_at: string
    }>>`
      SELECT id, external_uid, url, source_url, title, pdf_filename, actioned_at, created_at
      FROM reference
      WHERE chef_id = ${ctx.chef.id}
      ORDER BY actioned_at NULLS FIRST, created_at DESC
    `
    if (refs.length === 0) return []
    const photos = await sql<Array<{ id: number; reference_id: number; url: string; is_primary: boolean; credit: string | null }>>`
      SELECT rp.id, rp.reference_id, a.url, rp.is_primary, a.credit
      FROM reference_photo rp
      JOIN asset a ON a.id = rp.asset_id
      JOIN reference r ON r.id = rp.reference_id
      WHERE r.chef_id = ${ctx.chef.id}
      ORDER BY rp.reference_id, rp.position
    `
    return refs.map(({ id, ...ref }) => ({
      ...ref,
      photos: photos.filter(p => p.reference_id === Number(id)).map(p => ({ id: p.id, url: p.url, is_primary: p.is_primary, credit: p.credit })),
    }))
  }),

  fetchTitle: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/references/fetch-title', tags: ['References'], summary: 'Fetch the page title for a URL', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ sourceUrl: z.string().url() }))
    .output(z.object({ title: z.string().nullable() }))
    .mutation(async ({ input }) => {
      const title = await fetchPageTitle(input.sourceUrl)
      return { title }
    }),

  extractPhotosFromUrl: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/references/{externalUid}/extract-photos-url', tags: ['References'], summary: 'Extract the OG image from a reference URL', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ externalUid: z.string() }))
    .output(z.object({ photo: z.object({ url: z.string() }).nullable() }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: string; url: string | null }>>`
        SELECT id, url FROM reference
        WHERE external_uid = ${input.externalUid} AND chef_id = ${ctx.chef.id}
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND' })
      const { id: referenceId, url } = rows[0]
      if (!url) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Reference has no URL.' })

      const result = await fetchOgImageWithCredit(url)
      if (!result) return { photo: null }

      const imageRes = await fetch(result.imageUrl, { signal: AbortSignal.timeout(10000) })
      if (!imageRes.ok) return { photo: null }
      const buffer = Buffer.from(await imageRes.arrayBuffer())
      if (buffer.length < 30_000) return { photo: null }
      const mime = imageRes.headers.get('content-type') ?? 'image/jpeg'

      const uploadedUrl = await uploadImage(buffer, cloudinaryFolder('recipe-photo'))
      const [asset] = await sql<Array<{ id: number }>>`
        INSERT INTO asset (url, mime_type, source_type, source_url, credit)
        VALUES (${uploadedUrl}, ${mime}, 'url', ${url}, ${result.credit})
        RETURNING id
      `
      const nextPos = await sql<Array<{ pos: number }>>`
        SELECT COALESCE(MAX(position) + 1, 0) AS pos FROM reference_photo WHERE reference_id = ${referenceId}
      `
      await sql`
        INSERT INTO reference_photo (reference_id, asset_id, is_primary, position)
        VALUES (${referenceId}, ${asset.id}, ${nextPos[0].pos === 0}, ${nextPos[0].pos})
      `
      return { photo: { url: uploadedUrl } }
    }),

  create: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/references', tags: ['References'], summary: 'Create a new reference', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      sourceUrl: z.string().url(),
      title:     z.string().optional(),
    }))
    .output(z.object({ externalUid: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const externalUid = generateExternalUid()
      const url = toUrl(input.sourceUrl)
      await sql`
        INSERT INTO reference (external_uid, chef_id, url, source_url, title)
        VALUES (${externalUid}, ${ctx.chef.id}, ${url}, ${input.sourceUrl}, ${input.title ?? null})
      `
      await logChefEvent(sql, ctx.chef.id, ChefEventType.REFERENCE_SAVED, { title: input.title ?? null, url })
      return { externalUid }
    }),

  setActioned: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/references/{externalUid}/actioned', tags: ['References'], summary: 'Mark or unmark a reference as actioned', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      externalUid: z.string(),
      actioned: z.boolean(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number }>>`
        SELECT id FROM reference WHERE external_uid = ${input.externalUid} AND chef_id = ${ctx.chef.id}
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND' })
      await sql`
        UPDATE reference SET actioned_at = ${input.actioned ? sql`NOW()` : sql`NULL`}
        WHERE id = ${rows[0].id}
      `
      return { success: true as const }
    }),

  update: protectedProcedure
    .meta({ openapi: { method: 'PATCH', path: '/references/{externalUid}', tags: ['References'], summary: 'Update a reference', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      externalUid: z.string(),
      title: z.string().nullable(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number }>>`
        SELECT id FROM reference WHERE external_uid = ${input.externalUid} AND chef_id = ${ctx.chef.id}
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND' })
      await sql`
        UPDATE reference SET title = ${input.title}
        WHERE id = ${rows[0].id}
      `
      return { success: true as const }
    }),

  attachPdf: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/references/{externalUid}/pdf', tags: ['References'], summary: 'Attach a PDF to a reference', protect: true } } satisfies OpenApiMeta)
    .input(z.object({
      externalUid:  z.string(),
      pdfFilename:  z.string(),
      pdfBase64:    z.string(),
    }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number }>>`
        SELECT id FROM reference WHERE external_uid = ${input.externalUid} AND chef_id = ${ctx.chef.id}
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND' })
      const data = Buffer.from(input.pdfBase64, 'base64')
      await sql`
        UPDATE reference SET pdf_filename = ${input.pdfFilename}, pdf_data = ${data}, pdf_added_at = NOW()
        WHERE id = ${rows[0].id}
      `
      return { success: true as const }
    }),

  removePdf: protectedProcedure
    .meta({ openapi: { method: 'DELETE', path: '/references/{externalUid}/pdf', tags: ['References'], summary: 'Remove the PDF from a reference', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ externalUid: z.string() }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number }>>`
        SELECT id FROM reference WHERE external_uid = ${input.externalUid} AND chef_id = ${ctx.chef.id}
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND' })
      await sql`DELETE FROM reference_photo WHERE reference_id = ${rows[0].id}`
      await sql`
        UPDATE reference SET pdf_filename = NULL, pdf_data = NULL, pdf_added_at = NULL
        WHERE id = ${rows[0].id}
      `
      return { success: true as const }
    }),

  extractPhotosFromPdf: protectedProcedure
    .meta({ openapi: { method: 'POST', path: '/references/{externalUid}/extract-photos-pdf', tags: ['References'], summary: 'Extract photos from an attached PDF', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ externalUid: z.string() }))
    .output(z.object({
      photos: z.array(z.object({ url: z.string(), is_primary: z.boolean() })),
    }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number; url: string | null; pdf_filename: string | null; pdf_data: Buffer | null }>>`
        SELECT id, url, pdf_filename, pdf_data FROM reference
        WHERE external_uid = ${input.externalUid} AND chef_id = ${ctx.chef.id}
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND' })
      const { id: referenceId, url: refUrl, pdf_filename, pdf_data } = rows[0]
      if (!pdf_data) throw new TRPCError({ code: 'BAD_REQUEST', message: 'No PDF attached to this reference.' })

      const images = extractImagesFromPdf(pdf_data)
      const uploaded: Array<{ url: string; is_primary: boolean }> = []
      for (let i = 0; i < images.length; i++) {
        try {
          const url = await uploadImage(images[i], cloudinaryFolder('recipe-photo'))
          const [asset] = await sql<Array<{ id: number }>>`
            INSERT INTO asset (url, mime_type, source_type, source_url, source_pdf_name)
            VALUES (${url}, 'image/jpeg', 'pdf', ${refUrl}, ${pdf_filename})
            RETURNING id
          `
          await sql`
            INSERT INTO reference_photo (reference_id, asset_id, is_primary, position)
            VALUES (${referenceId}, ${asset.id}, ${i === 0}, ${i})
          `
          uploaded.push({ url, is_primary: i === 0 })
        } catch (err) {
          console.error('[reference extractPhotosFromPdf] Cloudinary upload failed for image', i, err)
        }
      }
      return { photos: uploaded }
    }),

  removePhoto: protectedProcedure
    .meta({ openapi: { method: 'DELETE', path: '/references/photos/{photoId}', tags: ['References'], summary: 'Remove a photo from a reference', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ photoId: z.number().int() }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ asset_id: number; url: string }>>`
        SELECT rp.asset_id, a.url FROM reference_photo rp
        JOIN reference r ON r.id = rp.reference_id
        JOIN asset a ON a.id = rp.asset_id
        WHERE rp.id = ${input.photoId} AND r.chef_id = ${ctx.chef.id}
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND' })
      const { asset_id, url } = rows[0]
      await sql`DELETE FROM reference_photo WHERE id = ${input.photoId}`
      try {
        await sql`DELETE FROM asset WHERE id = ${asset_id}`
        await deleteImage(url)
      } catch {
        // asset still referenced by another photo table — leave it
      }
      return { success: true as const }
    }),

  getPdf: protectedProcedure
    .meta({ openapi: { method: 'GET', path: '/references/{externalUid}/pdf', tags: ['References'], summary: 'Get the PDF attached to a reference', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ externalUid: z.string() }))
    .output(z.object({ pdfBase64: z.string(), pdfFilename: z.string() }))
    .query(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ pdf_filename: string | null; pdf_data: Buffer | null }>>`
        SELECT pdf_filename, pdf_data FROM reference
        WHERE external_uid = ${input.externalUid} AND chef_id = ${ctx.chef.id}
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND' })
      const { pdf_filename, pdf_data } = rows[0]
      if (!pdf_data) throw new TRPCError({ code: 'NOT_FOUND', message: 'No PDF attached to this reference.' })
      return { pdfBase64: pdf_data.toString('base64'), pdfFilename: pdf_filename ?? 'document.pdf' }
    }),

  delete: protectedProcedure
    .meta({ openapi: { method: 'DELETE', path: '/references/{externalUid}', tags: ['References'], summary: 'Delete a reference', protect: true } } satisfies OpenApiMeta)
    .input(z.object({ externalUid: z.string() }))
    .output(z.object({ success: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const sql = getDb()
      const rows = await sql<Array<{ id: number, title: string | null, url: string | null }>>`
        SELECT id, title, url FROM reference WHERE external_uid = ${input.externalUid} AND chef_id = ${ctx.chef.id}
      `
      if (rows.length === 0) throw new TRPCError({ code: 'NOT_FOUND' })
      await sql`DELETE FROM reference WHERE id = ${rows[0].id}`
      await logChefEvent(sql, ctx.chef.id, ChefEventType.REFERENCE_DELETED, { title: rows[0].title, url: rows[0].url })
      return { success: true as const }
    }),
})
