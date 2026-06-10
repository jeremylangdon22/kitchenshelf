import { auth } from '@clerk/nextjs/server'
import { createTRPCProxyClient, httpBatchLink } from '@trpc/client'
import type { AppRouter } from '@gourmise/api'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ uid: string }> },
) {
  const { uid } = await params
  const { userId, getToken } = await auth()
  if (!userId) return new Response(null, { status: 401 })

  const token = await getToken()
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3002'

  const api = createTRPCProxyClient<AppRouter>({
    links: [
      httpBatchLink({
        url: `${apiUrl}/trpc`,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }),
    ],
  })

  let pdfBase64: string
  let pdfFilename: string
  try {
    const result = await api.reference.getPdf.query({ externalUid: uid })
    pdfBase64 = result.pdfBase64
    pdfFilename = result.pdfFilename
  } catch {
    return new Response(null, { status: 404 })
  }

  const bytes = Buffer.from(pdfBase64, 'base64')
  const safeName = pdfFilename.replace(/[^a-zA-Z0-9._-]/g, '_')
  return new Response(bytes, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${safeName}"`,
      'Content-Length': String(bytes.length),
    },
  })
}
