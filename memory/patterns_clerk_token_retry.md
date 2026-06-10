---
name: Clerk token — keep it simple
description: Why we reverted the token cache and use plain await getToken()
type: feedback
---

Use the simple `await getToken()` pattern in `TrpcProvider.headers()` — do NOT reintroduce a token cache, background refresh interval, or UNAUTHORIZED retry.

**Why:** In May 2026 we replaced `await getToken()` with a `tokenCacheRef` + 30s background refresh because `getToken()` was thought to hang mid-flight. That added cold-cache UNAUTHORIZED errors on mount and Fast Refresh, requiring a further retry patch. The complexity compounded the original problem rather than solving it. We reverted to the plain `await getToken()` to establish a clean baseline and diagnose the actual hang if/when it recurs.

**How to apply:** If `getToken()` hangs again, reproduce it, measure it, and find the root cause before adding caching. The `getTokenRef` ref-forwarding pattern (to avoid stale closure in `useState(() => trpc.createClient(...))`) is still correct and should stay.
