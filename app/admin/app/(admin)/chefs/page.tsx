'use client'

import { useState } from 'react'
import Link from 'next/link'
import { trpc } from '../../../lib/trpc'

export default function ChefsPage() {
  const [search, setSearch] = useState('')
  const [committed, setCommitted] = useState('')

  const { data, isLoading } = trpc.admin.listChefs.useQuery({ search: committed || undefined })

  function handleSearch(e: React.FormEvent) {
    e.preventDefault()
    setCommitted(search.trim())
  }

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-xl font-semibold text-ink mb-6">Chefs</h1>

      <form onSubmit={handleSearch} className="flex gap-2 mb-6">
        <input
          type="search"
          placeholder="Search by name, handle, email, or UID…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-ring flex-1"
        />
        <button
          type="submit"
          className="rounded-lg bg-surface-inverse px-4 py-1.5 text-sm font-medium text-white hover:bg-zinc-700"
        >
          Search
        </button>
        {committed && (
          <button
            type="button"
            onClick={() => { setSearch(''); setCommitted('') }}
            className="text-sm text-ink-subtle hover:text-ink"
          >
            Clear
          </button>
        )}
      </form>

      {isLoading ? (
        <p className="text-ink-subtle text-sm">Loading…</p>
      ) : !data?.length ? (
        <p className="text-ink-subtle text-sm">No chefs found.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-ink-subtle uppercase tracking-wide">
              <th className="pb-2"></th>
              <th className="pb-2 font-medium">UID <span className="normal-case text-ink-faint">(clerk ⎘)</span></th>
              <th className="pb-2 font-medium">Handle</th>
              <th className="pb-2 font-medium">Email</th>
              <th className="pb-2 font-medium">Joined</th>
              <th className="pb-2 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {data.map(chef => (
              <tr key={chef.id} className="border-b border-line-subtle hover:bg-surface-subtle">
                <td className="py-2 pr-4">
                  {chef.is_admin
                    ? <span className="text-xs font-medium text-ink-muted bg-surface-raised rounded px-1.5 py-0.5">admin</span>
                    : <span className="text-xs text-ink-subtle">chef</span>
                  }
                  {chef.is_deleted && <span className="ml-2 text-xs text-danger-ink">deleted</span>}
                </td>
                <td className="py-2 pr-4 text-ink-muted font-mono text-xs">
                  <span className="flex items-center gap-2">
                    {chef.external_uid}
                    <button
                      onClick={() => navigator.clipboard.writeText(chef.external_clerk_uid)}
                      className="text-ink-faint hover:text-ink-muted transition-colors"
                      title={`Copy Clerk UID: ${chef.external_clerk_uid}`}
                    >
                      ⎘
                    </button>
                  </span>
                </td>
                <td className="py-2 pr-4 font-medium text-ink">{chef.handle}</td>
                <td className="py-2 pr-4 text-ink-muted">{chef.email_address}</td>
                <td className="py-2 pr-4 text-ink-subtle whitespace-nowrap">
                  {new Date(chef.created_at).toLocaleDateString()}
                </td>
                <td className="py-2">
                  <div className="flex items-center gap-2 justify-end">
                    <Link
                      href={`/chefs/${chef.external_uid}`}
                      className="text-xs text-ink-subtle hover:text-ink"
                    >
                      View →
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
