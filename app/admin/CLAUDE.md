# Admin app — conventions

## Search pattern

Chef search (`chefs/page.tsx`) is intentionally **server-side**: the query fires on form submit,
not on every keystroke. This is correct — the full chef list is never loaded client-side. Do not
change it to real-time/onChange filtering.

Client-side filtering (onChange + useMemo) is only appropriate when data is already fetched in full,
as in the catalog food-item tree.

## Data invalidation

Use `trpc.useUtils()` + `utils.admin.<query>.invalidate()` after mutations — not `refetch()`.
This is consistent with the main app and allows React Query to coordinate cache updates correctly.

## SharedProps noops

The `SharedProps` type (from `@gourmise/ui`) includes callbacks for suppress, staple, and move.
In the platform catalog view these are intentionally noops — those operations are chef-specific and
not available when browsing the platform item tree. The chef detail view wires them up fully.
