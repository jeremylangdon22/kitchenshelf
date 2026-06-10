# System Architecture

Gourmise is an invite-only recipe and kitchen management platform. Chefs save recipes (manually or by importing from a URL or PDF), manage a pantry, build grocery lists, and track food items. There is a separate admin app for managing chefs and the platform food item catalogue.

## Monorepo structure

```
kitchenshelf/
├── app/
│   ├── www/        # Marketing / waitlist site (Next.js 15)
│   ├── app/        # Chef-facing app (Next.js 15)
│   └── admin/      # Internal admin app (Next.js 15)
├── job/
│   └── inbound-email/  # Email ingest Lambda (Fastify on Lambda)
├── lib/
│   ├── db/         # Database client, migrations, shared helpers (@gourmise/db)
│   ├── ingest/     # PDF/HTML recipe extraction, ingredient parser (@gourmise/ingest)
│   ├── ui/         # Shared React components and tree utilities (@gourmise/ui)
│   └── config/     # Shared TypeScript/ESLint config
├── app/api/        # tRPC API server (Fastify on Lambda, @gourmise/api)
├── test/
│   └── integration/    # Integration test suite (@gourmise/integration)
├── infra/          # OpenTofu (infrastructure as code)
└── script/         # Dev and deployment scripts
```

Package manager: **pnpm** with workspaces. Build orchestration: **Turborepo**.

---

## Tech stack

| Layer | Technology | Notes |
|---|---|---|
| Frontend | Next.js 15 (App Router), Tailwind CSS | Three separate Next.js apps |
| API | Fastify + tRPC v11, TypeScript | End-to-end type safety with frontend |
| API docs | `trpc-to-openapi` + Swagger UI | OpenAPI spec at `/openapi.json`; UI embedded in admin at `/api-docs` (auto-injects Clerk token); every procedure must include `.meta({ openapi: {...} })` |
| Database | Postgres (`BURST_S`) | OLTP + analytics on one platform |
| Auth | Clerk (Gmail OAuth, invite-only) | Separate Clerk accounts per environment |
| Hosting — frontends | Vercel | Auto-deploys from GitHub |
| Hosting — API | AWS Lambda + API Gateway | `gourmise-api-{env}` |
| Hosting — email ingest | AWS Lambda | `gourmise-inbound-email-{env}` |
| CDN / edge | Cloudflare | In front of every subdomain; WAF, rate limiting, DDoS protection |
| Email | AWS SES | Inbound: recipe saving; outbound: transactional (not yet wired) |
| Storage | AWS S3 | Inbound email storage (30-day expiry) |
| Notifications | AWS SNS | Triggers inbound-email Lambda from SES |
| Secrets | AWS SSM Parameter Store | Referenced by Lambda at deploy time |
| IaC | OpenTofu (Terraform-compatible) | State in S3, lock in DynamoDB |

---

## Request flow

### Chef app (browser → API)

```
Chef browser
  → Cloudflare (TLS termination, WAF, rate limiting)
  → API Gateway HTTP API (gourmise-api-{env})
  → Lambda (gourmise-api-{env}) — Fastify + tRPC
  → Postgres (gourmise_{env} schema)
```

Auth is handled by Clerk: the browser holds a Clerk session JWT, the API verifies it on every request via `@clerk/fastify`, then looks up the chef row by `external_clerk_uid`.

### Email ingest (recipe saving by email)

```
Chef sends email to save@recipes.gourmise.net
  → Cloudflare (MX record) → SES receipt rule
  → S3 (raw email stored)
  → SNS topic → Lambda (gourmise-inbound-email-{env})
  → URL extracted from body → recipe import pipeline
  → Postgres
```

### Frontend deploys

```
Push to main (or version tag)
  → GitHub Actions
  → Vercel (www, app, admin) via GitHub integration
```

Frontends are served directly from Vercel's edge network, fronted by Cloudflare DNS (proxied).

---

## Environments

| | local | staging | prod |
|---|---|---|---|
| www | localhost:3000 | www-staging.gourmise.net | www.gourmise.net |
| app | localhost:3001 | app-staging.gourmise.net | app.gourmise.net |
| admin | localhost:3002 | admin-staging.gourmise.net | admin.gourmise.net |
| api | localhost:3003 | api-staging.gourmise.net | api.gourmise.net |
| Database | local Docker Postgres | Snowflake `gourmise_staging` | Snowflake `gourmise_prod` |
| Clerk | dev instance (shared) | staging instance | prod instance |
| AWS resources | — | `gourmise-*-staging` | `gourmise-*-prod` |
| Vercel target | Development | Preview | Production |
| SSM prefix | `.env.local` | `/gourmise/staging/` | `/gourmise/prod/` |

Staging deploys on every push to `main`. Prod deploys on version tags (`v*.*.*`).

---

## Key architectural decisions

These have been made consciously — don't re-litigate without a strong new reason.

| Decision | Why |
|---|---|
| **Postgres** for OLTP | Unified platform with Snowflake analytics; avoids managing a separate RDS instance |
| **tRPC** over REST or GraphQL | TypeScript monorepo — end-to-end type safety from DB to browser with no code generation |
| **Fastify** over Express/NestJS | Performance, plugin ecosystem, good Lambda fit |
| **Clerk** over Auth0/Cognito | Fast setup, excellent Next.js SDK, built-in invite allowlist |
| **Lambda** over Fargate/ECS | Near-zero cost at hobby scale; no idle server cost |
| **API Gateway** over Lambda Function URLs | Built-in rate limiting and throttling |
| **Cloudflare** before any AWS equivalent | Already in front of everything; WAF and rate limiting are free at this scale |
| **No Redis / no cache layer** | Postgres is fast enough; adds complexity with no current benefit |
| **No PgBouncer / no VPC** | Direct Lambda → Postgres connections are fine at low concurrency; VPC adds cold start overhead |
| **OpenTofu** over SST/CDK | Industry-standard HCL; not tied to a specific framework |
| **Soft delete for chefs** | Retain data for analytics; access revoked by `is_deleted` check in auth context |
| **Atomic recipe updates** | Full recipe state sent on every update; server reconciles — simpler than partial patch logic |
| **`external_` prefix** for external IDs | e.g. `external_clerk_uid` — makes it clear the value is owned by a third party |
| **Singular names** everywhere | Tables, directories, packages: `chef`, `recipe`, `app/`, `lib/` |
| **`position`** for ordering columns | Not `display_order`, `sort_order`, or `rank` |
| **`kind`** for type discrimination | Use a `kind` column rather than separate tables per type or polymorphic joins — keeps the schema flat and queries simple |

For intentional scaling trade-offs and what we'd change under load, see **[SCALING_ARCHITECTURE.md](SCALING_ARCHITECTURE.md)**.

---

## Key docs

| Doc | What it covers |
|---|---|
| [ERD.md](ERD.md) | Full entity relationship diagram |
| [CONVENTIONS.md](CONVENTIONS.md) | Naming conventions, column patterns, code style |
| [CICD_ARCHITECTURE.md](CICD_ARCHITECTURE.md) | Deployment pipeline, workflow order, environment config |
| [SCALING_ARCHITECTURE.md](SCALING_ARCHITECTURE.md) | Intentional trade-offs at hobby scale and what changes at growth |
| [ACTIVITY_LOGGING.md](ACTIVITY_LOGGING.md) | Chef event log — event types, log levels, adding new events |
| [TESTING_ARCHITECTURE.md](TESTING_ARCHITECTURE.md) | Test layers, packages, and patterns |
| [SETUP.md](SETUP.md) | Local development setup |
