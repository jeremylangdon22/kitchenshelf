# Gourmise — CI/CD Roadmap

Target state for a CI/CD pipeline that supports multiple deployments per day at team scale.
See `CICD_ARCHITECTURE.md` for current pipeline documentation.

---

## Target Environment Hierarchy

```
Local → Preview (per-branch) → Staging (main) → Production
```

| Environment | Trigger | Purpose |
|---|---|---|
| **Local** | Manual | Fast feedback. Local DB, local API, Clerk dev instance. Write and initially verify code here. |
| **Preview** | Push to any branch | Full-stack cloud environment per feature branch. Used for PR review, design review, QA testing the branch in isolation before merge. Ephemeral — torn down when branch merges. |
| **Staging** | Merge to `main` | Always reflects `main`. Integration testing across all merged features. Pre-prod validation. Stakeholder demos. Validates the production deployment model (Lambda + Snowflake). |
| **Production** | Auto after smoke tests (see Phase 5) | What customers see. |

### Target infrastructure per environment

| Layer | Local | Preview | Staging | Production |
|---|---|---|---|---|
| Frontend | Next.js dev server | Vercel staging preview | Vercel staging production | Vercel prod production |
| API | Fastify direct | Container (Railway) | Lambda | Lambda |
| Database | Docker Postgres | Snowflake Postgres (`gourmise_preview`, seeded from staging) | Snowflake Postgres | Snowflake Postgres |
| Auth | Clerk dev instance | Clerk staging instance | Clerk staging instance | Clerk prod instance |

**Parity break at Preview → Staging is API-layer only.** The database platform is consistent across preview, staging, and production — all Snowflake Postgres. The only difference is the API deployment model: Railway containers for preview (ephemeral, per-branch) vs Lambda for staging and prod. Preview tests *features*; staging validates the *production deployment model* (Lambda + Snowflake). The preview DB isolation approach is intentionally simple for now — per-branch DB isolation via Neon is a named future upgrade (see Phase 2a).

### Key principle: deploy ≠ release

Feature flags decouple when code ships (deployment) from when users see it (release). Code in production behind a flag is invisible until a human enables it. This is what enables multiple deploys per day — incomplete features can merge to `main` safely.

---

## Phase 1 — Branch Protection
**Goal:** Make CI mandatory, not advisory.

- [ ] Add lint and test jobs to `.github/workflows/ci.yml` — currently only `pnpm typecheck` runs on PRs; lint (`pnpm lint`) and tests (`./script/test_local.sh` equivalent) must be added before branch protection can require them
- [ ] Add `.github/CODEOWNERS` — `infra/`, auth code, `.github/` require owner review
- [ ] Enable GitHub branch protection on `main`:
  - Require PR before merging (no direct commits)
  - Required status checks: `CI / ci` (typecheck), `CI / lint`, `CI / test`
  - Require 1 approving review
  - Require branch to be up to date before merge
  - No force pushes, no deletions

**Why first:** Every other phase depends on clean, enforced CI. Branch protection makes "CI is green" a hard gate, not a suggestion.

---

## Phase 2 — Per-Branch Preview Environments
**Goal:** Every PR gets a full-stack, authenticated preview environment — isolated frontend, API, and database — with realistic data, that any teammate can use without touching staging.

### 2a — Database: Snowflake Postgres (shared preview instance)
- [ ] Provision a new Snowflake Postgres database `gourmise_preview` on the existing `gourmise` BURST_S Postgres instance
- [ ] Seed it via `pg_dump` from `gourmise_staging` + `pg_restore`; refresh manually or on a schedule as needed
- [ ] All preview branch API containers share this one database — no per-branch DB isolation yet

**Why this first:** The preview environment is 100% ephemeral and isolated from staging and prod. Getting the DB approach wrong has zero cost — it can be evolved without touching any real environment. Per-branch DB isolation is a future upgrade, not a day-one requirement. Using Snowflake Postgres (rather than a separate platform like Railway Postgres) keeps the database platform consistent across all environments.

**Future upgrade — Neon per-branch isolation:** When simultaneous preview branches start causing DB conflicts, introduce Neon. A scheduled job pg_dumps `gourmise_staging` into a Neon seed DB weekly; each PR branches from the seed instantly (copy-on-write, realistic data, migrations applied). Snowflake's zero-copy clone does not apply here — it covers native Snowflake tables only, not managed Postgres.

### 2b — API: Railway container
- [ ] Verify existing `Dockerfile` in `app/api/` works in Railway build environment — runs Fastify server directly (bypasses Lambda adapter; application code unchanged)
- [ ] Connect Railway to the GitHub repo: auto-deploys a container per branch at `{branch}.api-staging.gourmise.net`, injecting the `gourmise_preview` Snowflake Postgres `DATABASE_URL`
- [ ] Add teardown: Railway tears down the container when the branch merges

### 2c — Frontend: authenticated Vercel previews
- [ ] Upgrade Clerk staging instance to Pro ($25/mo)
- [ ] Clerk staging: add `https://*.app-staging.gourmise.net` as wildcard allowed redirect URL
- [ ] Vercel `gourmise-app-staging`: add `*.app-staging.gourmise.net` as wildcard domain; configure preview deployments to use `{branch}.api-staging.gourmise.net` as API URL
- [ ] Cloudflare: wildcard CNAME `*.app-staging.gourmise.net` → Vercel
- [ ] Repeat for admin: `*.admin-staging.gourmise.net`
- [ ] Update `/check-ci` to surface per-branch preview URL
- [ ] Update `go.html` with per-branch preview link

**Full-stack isolation flow (MVP):**
```
One-time (or periodic):
  pg_dump gourmise_staging → restore into gourmise_preview (Snowflake Postgres)

PR opened →
  Railway: API container deployed at {branch}.api-staging.gourmise.net → gourmise_preview
  Vercel: preview built at {branch}.app-staging.gourmise.net → branch API → gourmise_preview

PR merged →
  Railway container torn down
  Vercel preview torn down
  (gourmise_preview persists — shared across all preview branches)
```

**Stripe in preview environments:** Railway supports Stripe — outbound API calls and inbound webhook endpoints both work. The limitation is webhook routing: Stripe webhooks are registered to a fixed URL, so payment events fire at the staging endpoint, not at per-branch preview URLs. In practice: Stripe checkout flows and API calls can be tested on preview; webhook handlers (payment succeeded, subscription cancelled, etc.) are tested on staging. This is an acceptable boundary — webhooks are server-to-server and don't require visual testing. If per-branch webhook testing becomes necessary, per-branch endpoints can be registered/deregistered via the Stripe API as part of the PR open/close CI workflow.

---

## Phase 3 — Sentry
**Goal:** Know within minutes if a deploy causes an error spike. Required before continuous deployment.

- [ ] Create Sentry projects (free tier — one per app: `gourmise-app`, `gourmise-admin`, `gourmise-api`)
- [ ] `@sentry/nextjs` in `app/app` and `app/admin`: client + server + edge configs, source maps via Vercel integration
- [ ] `@sentry/node` in `app/api` (Fastify/Lambda): error handler middleware, Lambda context
- [ ] Attach Clerk user ID to Sentry scope on authentication
- [ ] Configure per-environment tags (staging vs prod)
- [ ] Deployment markers: record each deploy in Sentry so error spikes are correlated to releases
- [ ] Alert rule: >1% error rate increase in a 5-minute window → notify

**Why third:** You cannot safely move to continuous deployment without knowing immediately when a deploy breaks something.

---

## Phase 4 — Feature Flags (GrowthBook)
**Goal:** Decouple deployment from release. Merge incomplete features to `main` safely. Enable per-user and percentage rollout.

- [ ] GrowthBook Cloud (free tier) — self-hostable later if needed
- [ ] `@gourmise/flags` package in `lib/` — typed flag definitions, wraps GrowthBook SDK, separate server and client exports
- [ ] Server-side SDK in Fastify API (`@growthbook/growthbook`)
- [ ] Client-side SDK in Next.js app and admin (`@growthbook/growthbook-react`)
- [ ] Staging and prod flag environments are independent — QA enables a flag in staging; separate decision to enable in prod
- [ ] Build first real feature behind a flag (pick a backlog item)
- [ ] Per-user and percentage rollout for canary releases

**Why fourth:** With monitoring (Phase 3) and clean CI (Phase 1), feature flags are the final piece enabling continuous deployment. They also eliminate the need for long-lived feature branches. Note: feature flags are not a substitute for per-branch infrastructure isolation (solved in Phase 2) — they are for controlling *release* to users, not for testing in isolation.

---

## Phase 5 — Continuous Deployment to Production
**Goal:** Every merge to `main` reaches production automatically after gates pass. Multiple deploys per day.

- [ ] **Immutable artifacts:** build the Lambda package once on merge to `main`, store in S3; prod deploy promotes that exact artifact rather than rebuilding — guarantees byte-for-byte identical code between staging and prod
- [ ] Smoke test suite (`test/smoke/`) — critical path only: health checks, key API calls, auth smoke; fast (<2 min)
- [ ] `smoke.yml` GitHub Actions workflow: runs against staging after staging deploy succeeds; if green, promotes the staged artifact to prod (no rebuild)
- [ ] Update `deploy.yml`: keep tag-based prod deploy as manual escape hatch; add auto-deploy path triggered by `smoke.yml` success
- [ ] Sentry deployment markers in both `deploy.yml` and `smoke.yml`
- [ ] Rollback runbook in `doc/`: feature flag kill switch first, Vercel/Lambda rollback second, Snowflake time travel last resort

**Why last:** Requires Sentry (know when it breaks), feature flags (incomplete features are safe in prod), and smoke tests (automated gate). Skip any of those and continuous deployment is reckless.

---

## Phase 6 — GitHub Merge Queue
**Goal:** Prevent "works on my branch, breaks main" at 10+ engineers merging simultaneously.

- [ ] Enable merge queue in GitHub repo settings
- [ ] Each PR is tested against the latest `main` before merging (serialized)
- [ ] Required status checks apply to the merge queue (same as branch protection)

**Why deferred:** Merge queues add latency — each PR waits its turn to be tested against HEAD. At solo or small-team scale that friction costs more than it saves. Enable when simultaneous merges start causing conflicts.

---

## Status

| Phase | Status |
|---|---|
| 1 — Branch protection | Not started |
| 2 — Per-branch preview environments | In progress (Clerk subdomain enabled; need Clerk Pro + Railway + `gourmise_preview` Snowflake Postgres DB) |
| 3 — Sentry | Not started (tracked in backlog #19) |
| 4 — Feature flags | Not started |
| 5 — Continuous deployment | Not started |
| 6 — Merge queue | Deferred |
