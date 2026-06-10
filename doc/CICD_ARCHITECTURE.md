# Gourmise — CI/CD Architecture

See `CICD_ROADMAP.md` for the target state and phased plan.

## Overview

- **Frontend**: Vercel (triggered by GitHub integration)
- **API Lambda + Job Lambdas**: GitHub Actions + esbuild + `aws lambda update-function-code`
- **Infrastructure**: GitHub Actions + OpenTofu
- **Database migrations**: GitHub Actions + Flyway

---

## Core Convention: Backwards Compatibility

**Every release must be backwards compatible.**

- Migrations are always additive first — new columns, new tables, new indexes
- Destructive changes (dropping columns, renaming) only after all code referencing them has been removed and deployed
- Breaking API changes require an expand/contract pattern across multiple releases — this is a manual, deliberate process and is not automated by the pipeline
- When in doubt: add, don't remove

---

## Deploy Order

Each deploy follows this order to ensure each layer is ready before the next depends on it:

```
1. Schema migrations (Flyway)
2. Lambda packages bundled with esbuild (zip files must exist before Terraform runs)
3. Infrastructure (OpenTofu apply)
4. Lambda code deployed (aws lambda update-function-code)
5. Frontend (Vercel — currently auto-triggered by GitHub push, runs in parallel with step 4)
```

> **Known issue:** Vercel deploys in parallel with Lambda deploy rather than waiting for it. Fix requires Vercel Pro (disable auto-deploy + trigger explicitly). Tracked in `memory/project_vercel_deploy_ordering.md`.

---

## Environments

| Environment | Trigger | Notes |
|---|---|---|
| **staging** | Auto on merge to `main` | Full deploy of all changed packages |
| **prod** | Tagged release | See below |

---

## Monorepo-Aware Deploys

GitHub Actions runs all deploy steps unconditionally on merge to `main` — no change detection gating. Each step is fast enough that selective deploys are not needed at current scale.

| Package | Deploy surface |
|---|---|
| `app/app` | Vercel |
| `app/admin` | Vercel |
| `app/api` | API Lambda (`gourmise-api-{env}`) |
| `job/inbound-email` | Lambda (`gourmise-inbound-email-{env}`) |
| `lib/db` | Flyway migrations |

---

## On Pull Request

Runs on every PR against `main`:

1. **Lint** — all packages
2. **Type-check** — all packages
3. **Unit + integration tests** (Vitest) — `./script/test_local.sh` equivalent

All checks must pass before merge.

> E2E tests (Playwright) and schema migration dry-runs are not yet wired into CI — tracked as future work.

> **Testing convention (to be detailed in testing strategy):** Integration tests must pass against the new schema with the current API code — proving backwards compatibility before any migration is merged. If old code passes against the new schema, it is safe to deploy the migration before the code change.

---

## On Merge to Main (Staging Deploy)

1. Flyway migration against `gourmise_staging`
2. esbuild bundle for `app/api` and `job/inbound-email`
3. OpenTofu apply (staging)
4. `aws lambda update-function-code` for API and inbound-email Lambdas
5. Vercel auto-deploys (triggered by GitHub push in parallel)

---

## Production Deploy (Tagged Release)

Production deploys are triggered by a Git tag. Same steps as staging deploy, targeting prod environment.

```bash
git tag v1.2.3
git push origin v1.2.3
```

> **Details TBD** — tagging workflow, approvals, and rollback procedure to be documented.

---

## Database Migrations (Flyway)

**Location**: `lib/db/migrations/`

**Versioned migrations** — run once, in order:
```
V1__create_chef.sql
V2__create_recipe.sql
V3__add_ingredient_preparation.sql
...
```

**Repeatable migrations** — re-run whenever the file changes, used for:
- Views
- `search_vector` tsvector maintenance triggers (recipe + reference)
- Any other DB objects that evolve over time

```
R__recipe_search_vector_trigger.sql
R__reference_search_vector_trigger.sql
```

Flyway runs as a Docker image in GitHub Actions before the API deploy step, using Postgres credentials from SSM Parameter Store.

---

## Secrets Management

All secrets stored in **AWS SSM Parameter Store** as `SecureString` (KMS-encrypted).

**Naming convention:**
```
/gourmise/prod/snowflake/password
/gourmise/prod/clerk/secret_key
/gourmise/prod/firecrawl/api_key
/gourmise/staging/snowflake/password
/gourmise/staging/clerk/secret_key
...
```

**IAM access scoped by environment** — staging Lambdas can only read `/gourmise/staging/*`, prod Lambdas can only read `/gourmise/prod/*`.

**GitHub Actions** assumes an IAM role via OIDC — no long-lived AWS credentials stored in GitHub. Actions pulls parameters from SSM at deploy time.

---

## Environment Promotion Flow

```
dev (local) → staging (merge to main) → prod (git tag)
```

- **Branch protection on `main`** — PRs required, all CI checks must pass before merge
- **Staging** — auto-deploys on every merge to `main`
- **Production** — cutting a tag is the sign-off. No separate approval step for now; can add required reviewers if team grows.

---

## Rollback Strategy

| Layer | Rollback Method | Speed |
|---|---|---|
| Frontend | Redeploy previous Vercel deployment (one click) | Immediate |
| Lambda | Point alias back to previous Lambda version | Immediate |
| Database | Not rolled back — backwards compatibility convention is the protection |  |

**Database rollback philosophy:**
- Flyway migrations are intentionally one-way — no automatic rollback
- Migrations run before the Lambda code update (step 1 before step 4 in the deploy order), so there is a brief window where the old Lambda runs against the new schema. Additive-only migrations ensure the old code can still read/write safely during this window.
- Staging and prod databases are fully isolated (`gourmise_staging` and `gourmise_prod`). Migrations on staging have no effect on prod schema.
- If a migration causes data corruption (should be extremely rare): **Snowflake time travel restore** — Snowflake retains historical data for up to 90 days

---

## OpenTofu State

State stored in S3 (`gourmise-terraform-state`, us-west-2) with DynamoDB locking (`gourmise-terraform-locks`).

Always init with backend flags before applying locally:
```bash
tofu -chdir=infra init -reconfigure \
  -backend-config="bucket=gourmise-terraform-state" \
  -backend-config="key=kitchenshelf/{env}/terraform.tfstate" \
  -backend-config="region=us-west-2" \
  -backend-config="dynamodb_table=gourmise-terraform-locks"
tofu -chdir=infra apply -var-file={env}.tfvars
```

---

## Infrastructure as Code

All AWS resources managed via OpenTofu (`infra/`). Lambda functions are bundled with esbuild and deployed via `aws lambda update-function-code`.
