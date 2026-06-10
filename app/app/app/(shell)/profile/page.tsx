'use client'

import { useState } from 'react'
import { trpc } from '../../../lib/trpc'

const inputCls = 'rounded-lg border border-line px-3 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-ring'

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-4 py-4 border-b border-line-subtle">
      <span className="text-xs text-ink-subtle w-24 shrink-0 pt-1">{label}</span>
      <div className="flex-1">{children}</div>
    </div>
  )
}

export default function ProfilePage() {
  const { data: chef, isLoading, error, refetch } = trpc.chef.getMe.useQuery()
  const update = trpc.chef.updateMe.useMutation({ onSuccess: () => { refetch(); setEditingField(null) } })

  const [editingField, setEditingField] = useState<'handle' | 'name' | 'bio' | null>(null)
  const [handle, setHandle]       = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName]   = useState('')
  const [bio, setBio]             = useState('')

  if (isLoading) return <div className="p-8 text-ink-subtle text-sm">Loading…</div>
  if (error) return <div className="p-8 text-sm text-ink-muted">Service temporarily unavailable. Please try again shortly.</div>
  if (!chef) return null

  function startEdit(field: 'handle' | 'name' | 'bio') {
    setHandle(chef!.handle)
    setFirstName(chef!.first_name)
    setLastName(chef!.last_name)
    setBio(chef!.bio ?? '')
    setEditingField(field)
  }

  function cancelEdit() {
    setEditingField(null)
    update.reset()
  }

  const displayName = [chef.first_name, chef.last_name].filter(Boolean).join(' ')

  return (
    <div className="p-8 max-w-lg">
      <h1 className="text-xl font-semibold text-ink mb-6">Profile</h1>

      {/* Handle */}
      <FieldRow label="Handle">
        {editingField === 'handle' ? (
          <div className="space-y-2">
            <input autoFocus value={handle} onChange={e => setHandle(e.target.value)}
              className={`${inputCls} w-full`} data-1p-ignore autoComplete="off" />
            {update.error && <p className="text-xs text-danger-ink">{update.error.message}</p>}
            <div className="flex gap-3">
              <button onClick={() => update.mutate({ handle: handle.trim() })} disabled={update.isPending}
                className="text-xs font-medium text-ink hover:underline disabled:opacity-50">
                {update.isPending ? 'Saving…' : 'Save'}
              </button>
              <button onClick={cancelEdit} className="text-xs text-ink-subtle hover:underline">Cancel</button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between group">
            <span className="text-sm text-ink">@{chef.handle}</span>
            <button onClick={() => startEdit('handle')}
              className="text-xs text-ink-faint hover:text-ink-secondary opacity-0 group-hover:opacity-100 transition-opacity">
              Edit
            </button>
          </div>
        )}
      </FieldRow>

      {/* Name */}
      <FieldRow label="Name">
        {editingField === 'name' ? (
          <div className="space-y-2">
            <div className="flex gap-2">
              <input autoFocus value={firstName} onChange={e => setFirstName(e.target.value)}
                placeholder="First" className={`${inputCls} flex-1`} data-1p-ignore autoComplete="off" />
              <input value={lastName} onChange={e => setLastName(e.target.value)}
                placeholder="Last" className={`${inputCls} flex-1`} data-1p-ignore autoComplete="off" />
            </div>
            {update.error && <p className="text-xs text-danger-ink">{update.error.message}</p>}
            <div className="flex gap-3">
              <button onClick={() => update.mutate({ firstName: firstName.trim(), lastName: lastName.trim() })} disabled={update.isPending}
                className="text-xs font-medium text-ink hover:underline disabled:opacity-50">
                {update.isPending ? 'Saving…' : 'Save'}
              </button>
              <button onClick={cancelEdit} className="text-xs text-ink-subtle hover:underline">Cancel</button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between group">
            <span className="text-sm text-ink">{displayName || <span className="text-ink-subtle">—</span>}</span>
            <button onClick={() => startEdit('name')}
              className="text-xs text-ink-faint hover:text-ink-secondary opacity-0 group-hover:opacity-100 transition-opacity">
              Edit
            </button>
          </div>
        )}
      </FieldRow>

      {/* Bio */}
      <FieldRow label="Bio">
        {editingField === 'bio' ? (
          <div className="space-y-2">
            <textarea autoFocus value={bio} onChange={e => setBio(e.target.value)}
              placeholder="A little about you…"
              rows={4}
              className={`${inputCls} w-full resize-none`} />
            {update.error && <p className="text-xs text-danger-ink">{update.error.message}</p>}
            <div className="flex gap-3">
              <button onClick={() => update.mutate({ bio: bio.trim() || null })} disabled={update.isPending}
                className="text-xs font-medium text-ink hover:underline disabled:opacity-50">
                {update.isPending ? 'Saving…' : 'Save'}
              </button>
              <button onClick={cancelEdit} className="text-xs text-ink-subtle hover:underline">Cancel</button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between group">
            <span className="text-sm text-ink whitespace-pre-wrap">
              {chef.bio || <span className="text-ink-subtle">—</span>}
            </span>
            <button onClick={() => startEdit('bio')}
              className="text-xs text-ink-faint hover:text-ink-secondary opacity-0 group-hover:opacity-100 transition-opacity ml-4 shrink-0">
              Edit
            </button>
          </div>
        )}
      </FieldRow>

      {/* Email — read only */}
      <FieldRow label="Email">
        <span className="text-sm text-ink-subtle">{chef.email_address}</span>
      </FieldRow>
    </div>
  )
}
