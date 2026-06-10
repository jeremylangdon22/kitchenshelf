# Gourmise — project notes

## Guiding Principles
1. Don’t assume. Don’t hide confusion. Surface tradeoffs.
2. Minimum code that solves the problem. Nothing speculative.
3. Touch only what you must. Clean up only your own mess.
4. Define success criteria. Loop until verified.

## Memory

At the start of every session, read `memory/MEMORY.md` to load project context (feedback, patterns, workflow diagrams).

When saving new memories, write them to `memory/` in this repo — not to `~/.claude/`. Use the same frontmatter format (`name`, `description`, `type`) and add a pointer to `memory/MEMORY.md`.

## Branch and PR workflow

All work happens on feature branches — never commit directly to `main`.

```
git checkout -b <short-description>   # start work
# ... commits ...
gh pr create                          # open PR when ready
# spawn code-reviewer agent with PR diff — independent cold-start review
# address feedback, then merge (squash merge — one clean commit per PR)
```

**Merge strategy: squash merge.** Each PR becomes one commit on `main`. Branch history is preserved on GitHub. This keeps `main` readable and bisectable without requiring clean commits during development.

Staging deploys automatically on every merge to `main`.

## Pre-commit checklist

Run these steps in order before opening a PR:

1. **Review the diff** — run `git diff main` and walk through changes with the user before proceeding
2. **Run migrations** *(if any migration files changed)* — run `./script/migrate_local.sh` and confirm no errors
3. `/need-events` — check that new mutations have appropriate event logging
4. `/need-tests` — check that new logic has test coverage
5. `/run-tests` — run the full test suite
6. `/need-docs` — check memory diagrams and doc/ are up to date
7. **Manual smoke test** — ask the user to test the affected apps before opening the PR

### After opening the PR

8. `/check-ci` — verify CI and Vercel are green
9. **Spawn pr-review agent** — after opening the PR, immediately spawn a `pr-review` agent with the PR diff so it reviews independently (cold start, no session context). Address any findings before merging.
10. `/ultrareview` — optional deeper multi-agent cloud pass; use selectively, not on every PR.

## go.html

`go.html` at the repo root is a browser-based quick-launch menu. It has copy buttons for local URLs, run commands, test commands, staging/prod URLs, redeploy triggers, and GitHub shortcuts. Keep it up to date when:
- A new app, service, or script is added
- A local port changes
- A new environment or deployment command is introduced

## Workflow diagrams

Mermaid sequence diagrams live in `memory/` at the repo root. Add one for each significant workflow as it's built out.

## To do

See `doc/BACKLOG.md`.

## Tech stack

- **Frontend:** Next.js 15 (App Router), Tailwind CSS, Clerk for auth
- **API:** Fastify, tRPC, TypeScript
- **Database:** Snowflake and Postgres
- **Auth:** Clerk — Gmail OAuth only, invite-only allowlist
- **Infrastructure:** AWS (Lambda, API Gateway, SSM, SES, S3, SNS), Cloudflare, Vercel
- **Image storage:** Cloudinary — recipe and reference photos uploaded via `uploadImage()` in `app/api/src/lib/cloudinary.ts`; credentials in SSM
- **IaC:** OpenTofu (Terraform-compatible), state in S3

## Architectural decisions — do not re-litigate

These have been made consciously. Only raise alternatives if there is a strong new reason.

- **Postgres** (Snowflake-managed, not RDS) for OLTP — unified platform with analytics; single `gourmise` BURST_S instance shared by staging (`gourmise_staging`) and prod (`gourmise_prod`); scale up with `ALTER POSTGRES INSTANCE "gourmise" SET COMPUTE_FAMILY = 'STANDARD_M'`
- **tRPC** over REST or GraphQL — TypeScript monorepo, end-to-end type safety
- **Fastify** over Express or NestJS
- **Clerk** for auth (not Auth0 or Cognito)
- **Lambda** over Fargate — cost at hobby scale
- **API Gateway** over Lambda Function URLs — rate limiting
- **OpenTofu** over SST or CDK — industry standard
- **Singular** directory and table names throughout (`chef`, `recipe`, `app/`, `lib/`)
- **`position`** not `display_order` for ordering columns
- **`external_clerk_uid`** not `clerk_id` — `external_` prefix for all external system references
- **Atomic recipe updates** — full recipe state sent on update, server reconciles
- **Soft delete** for chefs — data retained for analytics
- **No Redis** — Postgres is fast enough at hobby scale

## Environments

| | local | staging | prod |
|---|---|---|---|
| www | localhost:3000 | www-staging.gourmise.net | www.gourmise.net |
| app | localhost:3001 | app-staging.gourmise.net | app.gourmise.net |
| admin | localhost:3003 | admin-staging.gourmise.net | admin.gourmise.net |
| api | localhost:3002 | api-staging.gourmise.net | api.gourmise.net |
| Vercel target | Development | Preview | Production |
| Clerk instance | dev (shared) | staging (separate Clerk account) | prod (separate Clerk account) |
| AWS resources | — | gourmise-*-staging | gourmise-*-prod |
| SSM prefix | .env.local | /gourmise/staging/ | /gourmise/prod/ |
| Database | local Docker postgres | Snowflake gourmise_staging | Snowflake gourmise_prod |

## Food item catalog conventions

Maintain parity across all naming and data conventions in the catalog layer.

### Naming
- **`item.name`** — Title Case; no hyphens (use spaces instead: "All Purpose Flour", "Parmigiano Reggiano", "Tri Tip"); plural for countable nouns ("Green Onions", "Chickpeas", "Eggplants"), singular/uncountable for everything else ("Garlic", "Cilantro", "Unsalted Butter")
- **`item_part.name`** — Title Case; these are recipe phrases and follow natural language ("Garlic Cloves", "Lemon Zest", "Egg Yolks")

### item_part matching
- **`item_part.name`** — canonical/plural form ("Egg Yolks", "Garlic Cloves", "Lemon Zest")
- **`item_part.ingredient_singular_name`** — singular for countable parts ("Egg Yolk", "Garlic Clove"); NULL for uncountable ("Lemon Zest", "Ginger Root")
- The parser builds its lookup map from both columns, so "egg yolk" and "egg yolks" both resolve without duplicate seed rows
- The parser normalizes hyphens → spaces at match time, so imported text like "Flat-Leaf Parsley" or "All-Purpose Flour" still resolves to the canonical item name — do not remove this logic

### Seed files
- `R__seed_item_parts.sql` is fully system-managed — it `DELETE`s all rows before reinserting, so stale rows never accumulate
- `R__seed_item_aliases.sql` is a no-op (the `item_alias` table was dropped in V63)
- Add a part when either: (a) the parser cannot resolve the expression on its own (e.g. "garlic cloves" would match "Cloves" the spice without a part), or (b) bolding the full phrase improves display — "Fresh Basil" as a part bolds "**Fresh Basil**" rather than "Fresh **Basil**"

## Code standards

- Max 50 lines per function — split longer functions into named helpers
- Use descriptive variable names — no single-letter names outside of loop indices
- No inline type assertions (`as Foo`) without a comment explaining why the cast is safe

## Code anti-patterns to avoid

1. **NO `any` types** — use `unknown`, a proper interface/type, or a Zod-inferred type. `any` defeats TypeScript's safety guarantees and propagates silently. If `any` is truly necessary, add `// eslint-disable-next-line @typescript-eslint/no-explicit-any` with a one-line justification.
2. **Max 4 positional parameters per function** — for 5+, accept a single typed params object instead. Makes call sites self-documenting and easier to extend.
3. **NO sequential `await` for independent operations** — when two `await` calls have no data dependency between them, they are independent; use `Promise.all()` instead.
4. **NO unvalidated external inputs** — every server entry point that accepts outside data (tRPC procedures, Fastify routes, webhook handlers) must validate with Zod. No raw `req.body` access.
5. **NO generic error handling** — no bare `catch (e) {}` or swallowed errors. Either handle the error meaningfully or rethrow with added context.
6. **NO TODO/FIXME comments** for product work — use `doc/BACKLOG.md` instead. Code-level `// TODO(<owner>): <reason>` is permitted only when tied to a specific deferred action with a clear trigger (e.g. a migration version or feature flag). Don't commit stubs or half-finished implementations.
7. **NO magic numbers or strings** — numeric thresholds, durations, retry counts, mime types, and similar domain values must be named constants (e.g. `const MIN_IMAGE_BYTES = 30_000 // filters thumbnails`). Index math (`0`, `1`, `-1`) and empty literals are fine.

## Business logic

Keep business logic **server-side only**. Rules like permissions, validation, and computed flags must live in the API, not the client. The client renders what the server tells it.

## tRPC response format

This project does **not** use a superjson transformer. tRPC responses are:

```
{ result: { data: <return_value> } }
```

Not:

```
{ result: { data: { json: <return_value> } } }   // ❌ wrong
```

When parsing raw fetch responses to the API, use `data?.result?.data?.field`, never `data?.result?.data?.json?.field`.

## Deployment

**Staging** deploys on every push to `main`. **Prod** deploys on version tags (`v*.*.*`).

Tag and push to release to prod:
```
git tag v1.2.3 && git push && git push origin v1.2.3
```

See `infra/CLAUDE.md` for deployment order details.
