---
title: Error Handling Patterns
updated: 2026-05-30
---

# Error Handling Patterns

Two layers catch database (and other API) failures: an SSR try/catch in the shell layout for page-load errors, and a root `error.tsx` boundary as a safety net for anything else. Client-side queries handle errors inline at the component level.

## Layer 1 — SSR layout (shell)

Server-side tRPC calls in shell layouts should be wrapped in try/catch when the app should show a graceful inline message on API failure. Use this pattern in `app/app/app/(shell)/layout.tsx` where an unreachable API should not crash the entire shell.

**Exception — admin layout:** `app/admin/app/(admin)/layout.tsx` intentionally does NOT use try/catch around its `admin.checkAccess` fetch. If the API is unreachable, the throw propagates to the root `error.tsx` (Layer 2), which shows "Service temporarily unavailable." This is intentional — the admin app has no meaningful fallback state, so letting Layer 2 handle it is correct.

```tsx
// app/app/app/(shell)/layout.tsx
let status: string
try {
  const result = await api.chef.provisionMe.mutate({ … })
  status = result.status
} catch {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center space-y-3">
        <p className="text-sm text-zinc-500">Service temporarily unavailable. Please try again shortly.</p>
        <a href="/" className="block text-sm text-zinc-900 underline">Retry</a>
      </div>
    </div>
  )
}
```

## Layer 2 — root error boundary

`app/app/app/error.tsx` is a Next.js App Router error boundary (must be `'use client'`). It catches any unhandled error thrown during SSR of child layouts and pages — a safety net for cases not explicitly handled in Layer 1.

```tsx
// app/app/app/error.tsx
'use client'
export default function GlobalError({ error, reset }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center space-y-3">
        <p className="text-sm text-zinc-500">Service temporarily unavailable. Please try again shortly.</p>
        <button onClick={reset} className="block w-full text-sm text-zinc-900 underline">Try again</button>
      </div>
    </div>
  )
}
```

Note: `error.tsx` at the same directory level as a `layout.tsx` does **not** catch errors thrown by that layout — it catches errors from child segments. So the root `error.tsx` catches errors from `(shell)/layout.tsx`, but not from `app/layout.tsx` itself.

## Layer 3 — client-side query errors

Pages with `useQuery` hooks destructure `error` and show an inline message. The API already returns a clean `message` string (`'Database unavailable'`), so displaying it directly is safe.

```tsx
const { data, isLoading, error } = trpc.recipe.list.useQuery()

{isLoading ? (
  <p className="text-zinc-400 text-sm">Loading…</p>
) : error ? (
  <p className="text-sm text-zinc-500">Service temporarily unavailable. Please try again shortly.</p>
) : …}
```

For early-return style pages (like Profile):

```tsx
if (isLoading) return <div className="p-8 text-zinc-400 text-sm">Loading…</div>
if (error) return <div className="p-8 text-sm text-zinc-500">Service temporarily unavailable. Please try again shortly.</div>
if (!data) return null
```

## Key files

| File | Role |
|------|------|
| `app/app/app/(shell)/layout.tsx` | Layer 1 — try/catch around `provisionMe` |
| `app/app/app/error.tsx` | Layer 2 — root error boundary (main app) |
| `app/admin/app/(admin)/layout.tsx` | No try/catch — relies on Layer 2 for API failures |
| `app/admin/app/error.tsx` | Layer 2 — root error boundary (admin app) |
| `app/app/app/(shell)/profile/page.tsx` | Layer 3 example — early-return style |
| `app/app/app/(shell)/recipes/page.tsx` | Layer 3 example — inline ternary style |
| `app/api/src/trpc.ts` | Throws `TRPCError('Database unavailable')` on DB failure |

## Notes

- In local dev, React Query logs failed queries to the console regardless of whether the error is handled in UI — this triggers the Next.js "N Issues" dev overlay. This is expected and does not appear in staging/prod.
- Mutation errors (`create.error`, `update.error`, etc.) are displayed inline next to the relevant form field — no change needed there, those are already handled per-mutation.
