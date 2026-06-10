'use client'

import { useEffect } from 'react'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center space-y-3">
        <p className="text-sm text-ink-muted">Service temporarily unavailable. Please try again shortly.</p>
        <button onClick={reset} className="block w-full text-sm text-ink underline">
          Try again
        </button>
      </div>
    </div>
  )
}
