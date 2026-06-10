# App — conventions

## tRPC client

Use `trpc.useUtils()` + `utils.<router>.<query>.invalidate()` after mutations — not `refetch()`. This lets React Query coordinate cache updates correctly.

## Data fetching

Prefer tRPC hooks for all API calls. If you ever need a raw `fetch` to the API (e.g., in a server component or middleware), note that this project does **not** use a superjson transformer — see the tRPC response format note in the root CLAUDE.md.
