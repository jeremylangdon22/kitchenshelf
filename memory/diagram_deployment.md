---
title: Deployment Pipeline
updated: 2026-04-15
---

# Deployment Pipeline

Two triggers: push to `main` → staging; version tag (`v*.*.*`) → prod. Both run the same ordered pipeline. Tests must pass before deploy starts.

```mermaid
sequenceDiagram
    participant Dev as Developer
    participant GH as GitHub Actions
    participant Postgres as Postgres (CI)
    participant Flyway as Flyway
    participant AWS as AWS
    participant Tofu as OpenTofu
    participant Vercel as Vercel

    Dev->>GH: git push main  (staging)<br/>git push origin v1.2.3  (prod)

    %% ── Test job ──────────────────────────────────────────────────────────────
    Note over GH,Postgres: test job (runs first)
    GH->>Postgres: spin up postgres:16 service container
    GH->>Flyway: migrate gourmise_test (lib/db/migrations)
    GH->>GH: pnpm --filter @gourmise/integration test
    Note over GH: deploy job blocked until test passes

    %% ── Deploy job ────────────────────────────────────────────────────────────
    Note over GH,Vercel: deploy job (needs: test)
    GH->>GH: build workspace packages<br/>(db, config, ingest)

    Note over GH,AWS: Step 1 — Migrations
    GH->>Flyway: migrate target DB (staging or prod)<br/>DATABASE_MIGRATION_URL from GitHub secret
    Note over Flyway: baselineOnMigrate=true — safe to run on fresh or existing DB

    Note over GH: Step 2 — Build Lambda packages
    GH->>GH: pnpm run package (job/inbound-email)<br/>→ dist/package.zip
    GH->>GH: pnpm run package (app/api)<br/>→ dist/package.zip

    Note over GH,Tofu: Step 3 — Infrastructure
    GH->>Tofu: tofu init (S3 backend, DynamoDB lock)
    GH->>Tofu: tofu apply -var-file={env}.tfvars
    Note over Tofu: Creates/updates Lambda functions, API Gateway,<br/>SES rules, S3, SNS, Cloudflare DNS, SSM params
    Tofu-->>AWS: infrastructure converged

    Note over GH,AWS: Step 4 — Deploy Lambdas
    GH->>AWS: lambda update-function-code<br/>gourmise-inbound-email-{env}
    GH->>AWS: lambda update-function-code<br/>gourmise-api-{env}
    Note over GH,AWS: Lambdas updated after Tofu so functions exist on first deploy

    Note over GH,Vercel: Step 5 — Frontend
    GH->>Vercel: automatic via Vercel GitHub integration
    Note over Vercel: main push → Preview (staging target)<br/>v*.*.* tag → Production
```

## Environments

| Trigger | Environment | AWS resources | DB |
|---------|-------------|---------------|----|
| push to `main` | staging | `gourmise-*-staging` | Snowflake `gourmise_staging` |
| tag `v*.*.*` | prod | `gourmise-*-prod` | Snowflake `gourmise_prod` |

## Key files

| File | Role |
|------|------|
| `.github/workflows/deploy.yml` | Full pipeline — test → migrate → package → tofu → lambda → frontend |
| `.github/workflows/ci.yml` | PR checks — typecheck only |
| `lib/db/migrations/` | Flyway SQL migrations (V1, V2, …) |
| `infra/` | OpenTofu root module |
| `infra/{staging,prod}.tfvars` | Per-environment variable overrides |
| `job/inbound-email/` | Inbound email Lambda |
| `app/api/` | API Lambda (Fastify) |

## Releasing to prod

```
git tag v1.2.3 && git push && git push origin v1.2.3
```

## Infrastructure changes

Always use OpenTofu (`infra/`) — never the AWS console or CLI one-offs. State in S3 bucket `gourmise-terraform-state` (us-west-2), lock table `gourmise-terraform-locks`.

To apply locally:
```
tofu -chdir=infra init -reconfigure \
  -backend-config="bucket=gourmise-terraform-state" \
  -backend-config="key=kitchenshelf/{env}/terraform.tfstate" \
  -backend-config="region=us-west-2" \
  -backend-config="dynamodb_table=gourmise-terraform-locks"
tofu -chdir=infra apply -var-file={env}.tfvars
```

## Known limitations / TODOs

- Vercel frontend deploys run in parallel with the workflow (triggered by the GitHub integration) — not explicitly sequenced after the API Lambda deploy. Could cause a brief window where new frontend hits old API on first deploy of a breaking change.
- TODO in deploy.yml: disable Vercel auto-deploy and trigger explicitly after step 4 for strict ordering
