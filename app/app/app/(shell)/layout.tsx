import { auth, currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { createTRPCProxyClient, httpBatchLink } from '@trpc/client'
import type { AppRouter } from '@gourmise/api'
import { AppShell } from './AppShell'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { userId, getToken } = await auth()
  if (!userId) redirect('/')

  const user = await currentUser()
  const primaryEmail = user?.emailAddresses.find(e => e.id === user.primaryEmailAddressId)
  if (!primaryEmail) redirect('/')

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

  let status: string
  try {
    const result = await api.chef.provisionMe.mutate({
      emailAddress: primaryEmail.emailAddress,
      firstName: user?.firstName ?? '',
      lastName: user?.lastName ?? '',
    })
    status = result.status
  } catch {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-3">
          <p className="text-sm text-ink-muted">Service temporarily unavailable. Please try again shortly.</p>
          <a href="/" className="block text-sm text-ink underline">Retry</a>
        </div>
      </div>
    )
  }

  const wwwUrl = process.env.NEXT_PUBLIC_WWW_URL ?? 'http://localhost:3000'
  if (status === 'unknown') redirect(`${wwwUrl}/access-pending?reason=unknown`)
  if (status === 'pending') redirect(`${wwwUrl}/access-pending`)

  return <AppShell>{children}</AppShell>
}
