# Scaling Architecture

This document records intentional decisions made at hobby scale and what we would put in place if traffic grew significantly. The goal is to build simply now without painting ourselves into a corner later.

## Current stack (intentional simplicity)

| Component | What we do now | Why |
|---|---|---|
| API hosting | AWS Lambda + API Gateway | No servers to manage; cost is near-zero at low traffic |
| Database | Postgres `BURST_S` (single instance, shared staging/prod schemas) | Unified analytics + OLTP platform; smallest compute tier |
| Connection pooling | None — postgres.js connects directly from Lambda | No infrastructure overhead; fine at low concurrency |
| Caching | None | Postgres is fast enough at hobby scale |
| Rate limiting | Cloudflare WAF rules | Already in front of every subdomain; free tier sufficient |
| VPC | None | Lambda reaches Postgres over public internet (SSL); avoids VPC complexity and Lambda cold start concerns |

---

## What we'd add at scale

### 1. Connection pooling — PgBouncer

**Trigger:** Lambda regularly running 10+ concurrent containers, or "too many connections" errors from Postgres.

**Why needed:** postgres.js defaults to `max: 10` connections per Lambda container. At Lambda's default concurrency limit of 1000, that's theoretically 10,000 direct DB connections — far beyond what `BURST_S` (or any small instance) can handle. PgBouncer decouples Lambda concurrency from real DB connections: 500 Lambda containers can share 20 real connections in transaction-mode pooling.

**What it requires:**
- VPC (Lambda + PgBouncer on a private network)
- PgBouncer on EC2 or ECS Fargate inside the VPC
- Lambda moved into the VPC (adds ~100ms to cold starts, though AWS has improved this)
- Security groups connecting Lambda → PgBouncer → Postgres

**Interim mitigation before adding PgBouncer:** cap the postgres.js pool size (`max: 2` or `3` per Lambda instance in `lib/db/src/client.ts`) to reduce the worst-case connection count. This delays exhaustion but doesn't solve it.

---

### 2. Separate Postgres instances for staging and prod

**Trigger:** staging load tests or migrations start affecting prod query performance (shared `BURST_S` instance).

**Why needed:** staging and prod currently share one Postgres instance (`gourmise_staging` and `gourmise_prod` schemas on the same `BURST_S`). Under load, a heavy staging migration or test run can contend with prod.

**What it requires:**
- Provision a second Postgres instance for staging
- Update `DATABASE_URL` in staging SSM params
- Separate Flyway migration runs per instance (already the case in CI)

---

### 3. Scale up Postgres compute

**Trigger:** DB CPU or memory saturation visible in Snowflake monitoring; slow query times under load.

**How:** `ALTER POSTGRES INSTANCE "gourmise" SET COMPUTE_FAMILY = 'STANDARD_M'` (or higher). Can be done live with no downtime.

**Note:** scale up compute *after* adding PgBouncer, not instead of it. A bigger instance without a pooler still gets hammered by direct Lambda connections.

---

### 4. Lambda concurrency limits and reserved concurrency

**Trigger:** a traffic spike or retry storm causes Lambda to scale to hundreds of containers, exhausting DB connections or downstream APIs.

**What it requires:**
- Set reserved concurrency on `gourmise-api-prod` to a safe ceiling (e.g. 50–100)
- Add SQS + Dead Letter Queue for async workloads (email ingest already Lambda-based; recipe import is a candidate)
- Cloudflare rate limiting rules tightened before raising concurrency limits

---

### 5. Read replica / query separation

**Trigger:** analytics or admin queries start affecting app response times.

**What it requires:**
- Postgres read replica (if supported) or separate analytics query path
- Admin app queries routed to replica; chef-facing mutations stay on primary

---

### 6. Auth provider — Clerk vs. Auth0

**Current decision:** Clerk. Chosen for fast setup, excellent Next.js/React SDK, and built-in invite-only allowlist support. Separate Clerk accounts per environment (dev shared, staging, prod) are already in place.

**Scaling concern:** Clerk pricing is MAU-based. At low user counts it's cheap or free; at tens of thousands of MAUs it becomes meaningfully expensive compared to Auth0, which has a different pricing curve at scale.

**Trigger for re-evaluating:** MAU cost on Clerk exceeds Auth0's equivalent tier, OR a feature need arises that Clerk doesn't support well (e.g. complex enterprise SSO, fine-grained org/role management).

**What a migration to Auth0 would require:**
- Replace `@clerk/nextjs` and `@clerk/fastify` with Auth0 SDKs across `app/`, `admin/`, and `api/`
- Replace `external_clerk_uid` column references throughout (rename to `external_auth_uid` or similar)
- Migrate webhook handling (`/webhooks/clerk`) to Auth0 Actions
- Re-provision all existing users (one-time migration of identities)
- Update all three Vercel environments and SSM params

**Decision:** stay on Clerk until the MAU cost or a feature gap makes Auth0 clearly better. The migration is well-defined but non-trivial — don't do it preemptively.

---

## What we would NOT change

- **Lambda over Fargate/ECS** — even at significant scale, Lambda's per-request cost model and zero-idle cost is preferable unless sustained high concurrency makes it uneconomical. Revisit only if p99 latency becomes a problem.
- **tRPC over REST/GraphQL** — end-to-end type safety benefit doesn't go away at scale.
- **Cloudflare in front of everything** — rate limiting, DDoS protection, and SSL termination stay at the edge regardless of scale.
- **OpenTofu for all infrastructure** — no exceptions at any scale.
