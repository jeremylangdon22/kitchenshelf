import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { AdminShell } from './AdminShell'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { userId, getToken } = await auth()
  if (!userId) redirect('/')

  const token = await getToken()
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3002'

  const res = await fetch(`${apiUrl}/trpc/admin.checkAccess`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({}),
  })
  const data = await res.json()
  const ok = data?.result?.data?.ok === true

  if (!ok) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-sm text-ink-subtle mb-1">admin.gourmise.net</p>
          <h1 className="text-xl font-medium text-ink mb-2">Not authorized</h1>
          <p className="text-sm text-ink-muted">Your account doesn&apos;t have access to this area.</p>
        </div>
      </div>
    )
  }

  return <AdminShell>{children}</AdminShell>
}
