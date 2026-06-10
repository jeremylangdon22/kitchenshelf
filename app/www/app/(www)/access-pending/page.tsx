'use client'

import Link from 'next/link'
import { SignOutButton } from '@clerk/nextjs'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'

function AccessPendingContent() {
  const searchParams = useSearchParams()
  const isUnknown = searchParams.get('reason') === 'unknown'

  return (
    <div className="max-w-md w-full text-center">
      <h1 className="text-2xl font-semibold text-ink mb-3">
        {isUnknown ? 'Access Denied' : 'Access Pending'}
      </h1>
      <p className="text-ink-muted mb-6">
        {isUnknown
          ? "You don't have access to Gourmise."
          : "Your account is pending approval. You'll receive an email when you've been granted access."}
      </p>
      {isUnknown && (
        <Link
          href="/waitlist"
          className="inline-block mb-6 text-sm text-ink underline underline-offset-2"
        >
          Sign up for the waitlist
        </Link>
      )}
      <div>
        <SignOutButton>
          <button className="text-sm text-ink-subtle hover:text-ink-secondary transition-colors">
            Sign out
          </button>
        </SignOutButton>
      </div>
    </div>
  )
}

export default function AccessPendingPage() {
  return (
    <div className="flex flex-1 items-center justify-center px-6">
      <Suspense>
        <AccessPendingContent />
      </Suspense>
    </div>
  )
}
