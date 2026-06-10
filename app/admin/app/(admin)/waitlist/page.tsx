'use client'

import { trpc } from '../../../lib/trpc'

export default function AdminPage() {
  const utils = trpc.useUtils()
  const { data, isLoading } = trpc.admin.listWaitlist.useQuery()

  const activate = trpc.admin.activateWaitlist.useMutation({
    onSuccess: () => utils.admin.listWaitlist.invalidate(),
  })

  const allowlist = trpc.admin.addToClerkAllowlist.useMutation({
    onSuccess: () => utils.admin.listWaitlist.invalidate(),
  })

  const invite = trpc.admin.sendWaitlistInvite.useMutation({
    onSuccess: () => utils.admin.listWaitlist.invalidate(),
  })

  const anyError = activate.error ?? allowlist.error ?? invite.error

  if (isLoading) {
    return <div className="p-8 text-ink-muted">Loading…</div>
  }

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-xl font-semibold text-ink mb-6">Waitlist</h1>

      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="text-left text-ink-muted border-b border-line">
            <th className="pb-2 pr-4 font-medium">Name</th>
            <th className="pb-2 pr-4 font-medium">Email</th>
            <th className="pb-2 pr-4 font-medium">Note</th>
            <th className="pb-2 pr-4 font-medium">Joined</th>
            <th className="pb-2 font-medium">Actions</th>
          </tr>
        </thead>
        <tbody>
          {data?.map(entry => (
            <tr key={entry.id} className="border-b border-line-subtle">
              <td className="py-3 pr-4 text-ink">
                {entry.first_name} {entry.last_name}
              </td>
              <td className="py-3 pr-4 text-ink-secondary">{entry.email_address}</td>
              <td className="py-3 pr-4 text-ink-muted max-w-xs truncate">{entry.note ?? '—'}</td>
              <td className="py-3 pr-4 text-ink-muted whitespace-nowrap">
                {new Date(entry.created_at).toLocaleDateString()}
              </td>
              <td className="py-3">
                {!entry.activated_at ? (
                  <button
                    onClick={() => activate.mutate({ waitlistId: entry.id })}
                    disabled={activate.isPending}
                    className="rounded-full bg-surface-inverse px-3 py-1 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50 transition-colors"
                  >
                    Activate
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    {entry.allowlisted_at ? (
                      <span className="text-xs text-ink-subtle">✓ Allowlisted</span>
                    ) : (
                      <button
                        onClick={() => allowlist.mutate({ waitlistId: entry.id })}
                        disabled={allowlist.isPending}
                        className="rounded-full bg-surface-inverse px-3 py-1 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50 transition-colors"
                      >
                        Add to Allowlist
                      </button>
                    )}
                    {entry.invite_sent_at ? (
                      <span className="text-xs text-ink-subtle">✓ Invited</span>
                    ) : (
                      <button
                        onClick={() => invite.mutate({ waitlistId: entry.id })}
                        disabled={invite.isPending}
                        className="rounded-full bg-surface-inverse px-3 py-1 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50 transition-colors"
                      >
                        Send Email
                      </button>
                    )}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {anyError && (
        <p className="mt-4 text-sm text-danger-ink">{anyError.message}</p>
      )}
    </div>
  )
}
