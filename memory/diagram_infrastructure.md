---
title: Infrastructure Management (OpenTofu)
updated: 2026-04-15
---

# Infrastructure Management (OpenTofu)

All infrastructure is managed via OpenTofu (`infra/`). Running `tofu apply` converges AWS (Lambda, API Gateway, SES, S3, SNS, IAM, ACM), Cloudflare (DNS, WAF, Turnstile), and Vercel (projects, domains) to match the declared state. Secrets are never hardcoded — they're stored in SSM and referenced at apply time. Never use the AWS console or CLI for one-off changes; everything must go through Tofu so state stays in sync.

---

## Workflow

```mermaid
sequenceDiagram
    participant Dev as Developer / CI
    participant Tofu as OpenTofu
    participant S3 as S3 (state)
    participant Dynamo as DynamoDB (lock)
    participant AWS as AWS
    participant CF as Cloudflare
    participant Vercel as Vercel

    Dev->>Tofu: tofu init -backend-config=... (S3 + DynamoDB)
    Tofu->>S3: fetch terraform.tfstate
    Tofu->>Dynamo: acquire state lock

    Dev->>Tofu: tofu apply -var-file={env}.tfvars
    Tofu->>AWS: SSM GetParameter (cloudflare_api_token, vercel_token, secrets)
    Note over Tofu: Providers initialised with secrets from SSM

    Tofu->>AWS: create/update Lambda functions
    Tofu->>AWS: create/update API Gateway HTTP API + custom domain
    Tofu->>AWS: create/update ACM certificate (DNS validation)
    Tofu->>CF: create/update CNAME for ACM DNS validation
    Tofu->>AWS: wait for certificate validation
    Tofu->>AWS: create/update SES receipt rule (prod manages rule set; staging adds its rule)
    Tofu->>AWS: create/update S3 bucket (inbound email storage, 30-day expiry)
    Tofu->>AWS: create/update SNS topic + Lambda subscription
    Tofu->>AWS: create/update IAM roles + policies
    Tofu->>CF: create/update DNS records (CNAME, MX, TXT, DKIM)
    Tofu->>CF: create/update WAF rate limit + firewall rules (prod only)
    Tofu->>CF: create/update Turnstile widget
    Tofu->>Vercel: create/update projects (www, app, admin)
    Tofu->>Vercel: create/update custom domains

    Tofu->>S3: write updated terraform.tfstate
    Tofu->>Dynamo: release state lock
    Tofu-->>Dev: apply complete
```

---

## Resource map

```mermaid
graph TD
    subgraph State["State (S3 + DynamoDB)"]
        TF["gourmise-terraform-state\nkitchenshelf/{env}/terraform.tfstate"]
        LOCK["gourmise-terraform-locks"]
    end

    subgraph AWS
        subgraph EmailIngest["email_ingest.tf"]
            SES["SES receipt rule\ngourmise-inbound (shared rule set)"]
            S3E["S3: gourmise-inbound-email-{env}\n30-day expiry"]
            SNS["SNS: gourmise-inbound-email-{env}"]
            LambdaEmail["Lambda: gourmise-inbound-email-{env}\nnodejs20.x, 30s, 256MB"]
            IAMEmail["IAM role: gourmise-inbound-email-{env}\nS3 read, SES send, SSM read"]
        end

        subgraph LambdaAPI["lambda_api.tf"]
            LambdaApi["Lambda: gourmise-api-{env}\nnodejs20.x, 30s, 512MB"]
            APIGW["API Gateway HTTP API\ngourmise-api-{env}"]
            ACM["ACM cert\napi[-staging].gourmise.net"]
            IAMApi["IAM role: gourmise-api-lambda-{env}"]
        end

        SSM["SSM Parameters\n/gourmise/{env}/*\n(managed outside Tofu)"]
    end

    subgraph Cloudflare["cloudflare.tf"]
        DNS["DNS records\nwww, app, admin → Vercel\napi[-staging] → API Gateway\nrecipes[-staging] MX → SES\nclerk.* CNAMEs"]
        EMAIL_DNS["Email DNS\nSPF TXT, DKIM × 3 CNAME\nDMARC TXT (prod only)"]
        WAF["WAF rules (prod only)\nRate limit: 100 req/min/IP\nFirewall: block empty UA\nChallenge: non-browser admin"]
        TURNSTILE["Turnstile widget\nwww.gourmise.net waitlist"]
        ZONE["Zone settings (prod only)\nSSL full, HTTPS always,\nTLS 1.2+"]
        REDIRECT["Page rule (prod only)\ngourmise.net → www.gourmise.net"]
    end

    subgraph Vercel["vercel.tf"]
        VWW["Project: gourmise-www-{env}\napp/www"]
        VAPP["Project: gourmise-app-{env}\napp/app"]
        VADMIN["Project: gourmise-admin-{env}\napp/admin"]
    end

    SES -->|store + notify| S3E
    SES -->|notify| SNS
    SNS -->|invoke| LambdaEmail
    IAMEmail -->|assume| LambdaEmail
    SSM -->|secrets at deploy| LambdaEmail
    SSM -->|secrets at deploy| LambdaApi

    LambdaApi --> APIGW
    APIGW -->|custom domain| ACM
    ACM -->|DNS validation| DNS
    IAMApi -->|assume| LambdaApi

    DNS -->|CNAME| APIGW
    DNS -->|CNAME| VWW
    DNS -->|CNAME| VAPP
    DNS -->|CNAME| VADMIN
    DNS -->|MX| SES
```

---

## Key files

| File | What it manages |
|------|-----------------|
| `infra/main.tf` | Providers (AWS, Cloudflare, Vercel), S3 backend config |
| `infra/email_ingest.tf` | SES receipt rule, S3 bucket, SNS, inbound-email Lambda, IAM |
| `infra/lambda_api.tf` | API Lambda, API Gateway, ACM cert, custom domain, DNS record |
| `infra/cloudflare.tf` | All DNS, WAF, Turnstile, zone settings, apex redirect |
| `infra/vercel.tf` | Vercel projects and custom domains |
| `infra/variables.tf` | Input variables |
| `infra/staging.tfvars` | Staging overrides |
| `infra/prod.tfvars` | Prod overrides |

## Env-specific notes

| Resource | staging | prod |
|----------|---------|------|
| SES rule set | uses shared `gourmise-inbound`, adds its own rule | manages rule set + active rule set |
| WAF rules | not created | created |
| Zone settings | not applied | applied |
| Apex redirect | not created | created |
| DMARC | not created | created |
| SPF | not created | created |
| Inbound email address | `save@recipes-staging.gourmise.net` | `save@recipes.gourmise.net` |
| API subdomain | `api-staging.gourmise.net` | `api.gourmise.net` |

## Running locally

```bash
tofu -chdir=infra init -reconfigure \
  -backend-config="bucket=gourmise-terraform-state" \
  -backend-config="key=kitchenshelf/{env}/terraform.tfstate" \
  -backend-config="region=us-west-2" \
  -backend-config="dynamodb_table=gourmise-terraform-locks"

tofu -chdir=infra apply -var-file={env}.tfvars
```

## SSM parameters (managed outside Tofu)

Secrets are stored in SSM and referenced by Tofu — never hardcoded. Use `script/sync-env-vercel.ts` to keep Vercel env vars in sync.

```
/gourmise/{env}/database_url
/gourmise/{env}/public_database_url
/gourmise/{env}/clerk_publishable_key
/gourmise/{env}/clerk_secret_key
/gourmise/{env}/clerk_webhook_secret
/gourmise/{env}/turnstile_secret_key
/gourmise/{env}/cloudflare_api_token
/gourmise/vercel/token
```
