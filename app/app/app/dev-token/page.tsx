'use client'

import { useAuth } from '@clerk/nextjs'
import { useEffect, useState } from 'react'

const TOKEN_TTL_MS = 55_000 // refresh just before Clerk's 60s expiry

export default function DevTokenPage() {
  const { getToken } = useAuth()
  const [token, setToken] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  async function refresh() {
    const t = await getToken()
    setToken(t)
  }

  useEffect(() => {
    refresh()
    const interval = setInterval(refresh, TOKEN_TTL_MS)
    return () => clearInterval(interval)
  }, [])

  async function copy() {
    if (!token) return
    await navigator.clipboard.writeText(token)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div style={{ fontFamily: 'monospace', padding: '1.5rem', maxWidth: '600px' }}>
      <div style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <strong style={{ fontSize: '0.85rem' }}>API token</strong>
        <button
          onClick={copy}
          disabled={!token}
          style={{
            fontSize: '0.75rem',
            padding: '0.2rem 0.6rem',
            border: '1px solid #ccc',
            borderRadius: '4px',
            cursor: token ? 'pointer' : 'default',
            background: copied ? '#d4edda' : '#f5f5f5',
          }}
        >
          {copied ? 'Copied!' : 'Copy'}
        </button>
        <span style={{ fontSize: '0.7rem', color: '#888' }}>auto-refreshes every 55s</span>
      </div>
      <textarea
        readOnly
        value={token ?? 'Loading…'}
        onClick={e => (e.target as HTMLTextAreaElement).select()}
        style={{
          width: '100%',
          height: '120px',
          fontSize: '0.65rem',
          fontFamily: 'monospace',
          border: '1px solid #ddd',
          borderRadius: '4px',
          padding: '0.5rem',
          resize: 'none',
          color: '#333',
          background: '#fafafa',
          boxSizing: 'border-box',
        }}
      />
    </div>
  )
}
