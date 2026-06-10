# API app — conventions

## Runtime

The Fastify API runs on AWS Lambda + API Gateway (`gourmise-api-{env}`), fronted by Cloudflare. Both staging and prod use the same Lambda-based setup.

Local: `localhost:3002`

## Structure

- `src/router.ts` — root tRPC router, composes all domain routers
- `src/routers/` — one file per domain (recipe, shop, chef, etc.)
- `src/lib/` — shared utilities (ingredient parser, etc.)
- `src/trpc.ts` — tRPC context and procedure builders

## Business logic

All business logic lives here — permissions, validation, computed flags. The client renders what the server tells it. Never push rules to the frontend.

## OpenAPI / Swagger

Every new tRPC procedure must include a `.meta({ openapi: { method, path, tags, summary, protect } })` block. Procedures without it are silently omitted from the Swagger docs at `localhost:3002/docs`.

- Router files import from `zod` (Zod 4)
- `protect: true` on all authenticated procedures (all except `waitlist.join`)
- Paths follow REST conventions: `GET` for queries, `POST`/`PATCH`/`DELETE` for mutations
- Tags map to router names: `Waitlist`, `Admin`, `Chef`, `Recipes`, `References`, `Shop`
- Use `z.coerce.number()` (not `z.number()`) for all integer fields in output schemas — `postgres.js` returns DB integers as JavaScript `BigInt` at runtime, which `z.number()` rejects
