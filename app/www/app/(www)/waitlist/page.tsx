'use client'

import { useState, useRef } from 'react'
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile'
import { trpc } from '../../../lib/trpc'

export default function WaitlistPage() {
  const [submitted, setSubmitted] = useState(false)
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    emailAddress: '',
    note: '',
  })
  const turnstileRef = useRef<TurnstileInstance>(null)
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)

  const join = trpc.waitlist.join.useMutation({
    onSuccess: () => setSubmitted(true),
    onError: () => {
      // Reset Turnstile on error so user can retry
      turnstileRef.current?.reset()
      setTurnstileToken(null)
    },
  })

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }))
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!turnstileToken) return
    join.mutate({
      firstName: form.firstName,
      lastName: form.lastName,
      emailAddress: form.emailAddress,
      note: form.note || undefined,
      turnstileToken,
    })
  }

  if (submitted) {
    return (
      <div className="flex flex-1 items-center justify-center px-6">
        <div className="max-w-md w-full text-center">
          <h1 className="text-2xl font-semibold text-ink mb-3">You&apos;re on the list</h1>
          <p className="text-ink-muted">
            We&apos;ll email you when your account is ready. Thanks for your interest in Gourmise.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-1 items-center justify-center px-6">
      <div className="max-w-md w-full">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold text-ink mb-2">Request early access</h1>
          <p className="text-ink-muted">
            Gourmise is in private beta. Leave your info and we&apos;ll be in touch.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex gap-4">
            <div className="flex-1 flex flex-col gap-1">
              <label htmlFor="firstName" className="text-sm font-medium text-ink-secondary">
                First name
              </label>
              <input
                id="firstName"
                name="firstName"
                type="text"
                required
                autoComplete="off"
                data-1p-ignore
                value={form.firstName}
                onChange={handleChange}
                className="rounded-lg border border-line px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="flex-1 flex flex-col gap-1">
              <label htmlFor="lastName" className="text-sm font-medium text-ink-secondary">
                Last name
              </label>
              <input
                id="lastName"
                name="lastName"
                type="text"
                required
                autoComplete="off"
                data-1p-ignore
                value={form.lastName}
                onChange={handleChange}
                className="rounded-lg border border-line px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="emailAddress" className="text-sm font-medium text-ink-secondary">
              Email address
            </label>
            <input
              id="emailAddress"
              name="emailAddress"
              type="email"
              required
              autoComplete="off"
              data-1p-ignore
              value={form.emailAddress}
              onChange={handleChange}
              className="rounded-lg border border-line px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="note" className="text-sm font-medium text-ink-secondary">
              Anything you&apos;d like us to know? <span className="font-normal text-ink-subtle">(optional)</span>
            </label>
            <textarea
              id="note"
              name="note"
              rows={3}
              value={form.note}
              onChange={handleChange}
              className="rounded-lg border border-line px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />
          </div>

          <Turnstile
            ref={turnstileRef}
            siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY!}
            onSuccess={setTurnstileToken}
          />

          {join.error && (
            <p className="text-sm text-danger-ink">{join.error.message}</p>
          )}

          <button
            type="submit"
            disabled={join.isPending || !turnstileToken}
            className="mt-2 rounded-full bg-surface-inverse px-6 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50 transition-colors"
          >
            {join.isPending ? 'Submitting…' : 'Request access'}
          </button>
        </form>
      </div>
    </div>
  )
}
