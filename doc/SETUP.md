# Gourmise — Account & Infrastructure Setup

Follow this order. Dependencies are noted — skipping ahead will cause issues, particularly around DNS propagation.

---

## 1. Domain — gourmise.net

- Purchase and register `gourmise.net` (if not already done)
- Keep at registrar temporarily — nameservers will move to Cloudflare in step 3

**Needed for:** Cloudflare DNS, AWS SES domain verification, Clerk OAuth callback URLs

---

## 2. GitHub

- Create repository (or organization + repository)
- Set branch protection on `main`:
  - Require PR before merging
  - Require status checks to pass (add CI checks once GitHub Actions is wired up)
  - No force push
- GitHub Actions secrets will be added incrementally as services are set up

**No external dependencies — do this early.**

---

## 3. Cloudflare

- Add `gourmise.net` to Cloudflare
- Update nameservers at registrar to point to Cloudflare
- Wait for nameserver propagation (minutes to hours)
- Configure DNS records as subsequent services require them (SES, Vercel, etc. will each add records)
- Enable WAF and rate limiting
- Create Turnstile site key (for waitlist form CAPTCHA)

**Needed for:** AWS SES domain verification, Vercel domain, MX record for inbound email

---

## 4. Snowflake

- Create Snowflake account
- Enable Postgres (OLTP)
- Create three databases: `gourmise_dev`, `gourmise_staging`, `gourmise_prod`
- Create service account credentials for each environment (dev, staging, prod)
- **Internal stages** — do NOT create manually; handled in Flyway migrations (version-controlled)
- **Network policies** — add your NordVPN static IP now; add NAT Gateway Elastic IP after Terraform (step 7)
  - **Temporary (current prod state):** Postgres ingress is open to `0.0.0.0/0` — Vercel has no fixed egress IPs. Security relies on postgres user passwords. Fix by enabling **Vercel Secure Compute** (dedicated VPC with fixed egress IP) and locking ingress back down to: NordVPN static IP + Vercel Secure Compute egress IP.
- Set up resource monitors to cap compute spend per environment
- Note connection strings for SSM Parameter Store (step 6)

**Needed for:** all database migrations, Cortex AI calls, asset storage

---

## 5. Clerk

- Create Clerk application
- Configure Gmail OAuth only (disable all other providers)
- Enable allowlist — add initial chef email addresses
- Create `admin` role
- Configure allowed redirect URLs:
  - `http://localhost:3000` (dev)
  - `https://staging.gourmise.net` (staging)
  - `https://gourmise.net` (prod)
- Note publishable key and secret key for each environment

**Needed for:** all authentication flows

---

## 6. AWS

- Create AWS account (or use existing)
- Set up IAM — create deployment user with least-privilege policy
- **SES domain verification:**
  - Add SES DNS records to Cloudflare (DKIM, SPF, DMARC)
  - Request SES production access (exits sandbox — required for inbound email)
  - Configure MX record in Cloudflare: `save@recipes.gourmise.net` / `save@recipes-staging.gourmise.net` → SES inbound endpoint
- Create S3 bucket for Terraform state
- Create DynamoDB table for Terraform state locking
- SSM Parameter Store — store secrets as `SecureString`:
  - Snowflake connection strings (dev, staging, prod)
  - Clerk secret keys (dev, staging, prod)
  - Firecrawl API key (deferred — only if Playwright proves insufficient)
  - Grafana Cloud OTLP endpoint + API key

**DNS propagation warning:** SES domain verification requires DNS records to propagate. Allow up to 72 hours for full propagation, though typically much faster.

---

## 7. Terraform

- Scaffold Terraform project (state backend: S3 + DynamoDB from step 6)
- Apply base infrastructure:
  - **VPC + NAT Gateway** — all Lambda traffic routes through NAT Gateway with a fixed Elastic IP (~$32/mo + data transfer). Provides a stable outbound IP for Snowflake network policies and other IP-restricted services.
  - API Gateway (rate limiting, throttling)
  - Lambda functions: `app/api`, `job/scraper`, `job/parser`, `job/inbound-email` — all deployed inside the VPC
  - SES inbound rule → S3 → Lambda trigger for `job/inbound-email`
  - IAM roles for each Lambda

**Stable IP allowlist (add to all Snowflake network policies):**
- Your NordVPN static IP — local dev machine
- Elastic IP (NAT Gateway) — Lambda functions + GitHub Actions (via self-hosted runner or added explicitly)

**Cloudflare DNS records** — manage all DNS records via the Cloudflare Tofu provider rather than manually. DNS records added manually before Tofu was set up should be imported into state (`tofu import`) rather than recreated. Key rules:
- Clerk subdomain records (`clerk.*`, `accounts.*`, `clkmail.*`, `clk._domainkey.*`, `clk2._domainkey.*`) must be **DNS only** (no Cloudflare proxy) — Clerk manages its own SSL.
- Vercel subdomain records (`www`, `app`, `admin`, `www-staging`, etc.) should be **Proxied** for DDoS protection.

---

## 8. Vercel

- Connect GitHub repository to Vercel
- Add `gourmise.net` and `staging.gourmise.net` domains
- Vercel will provide DNS records — add them to Cloudflare
- Configure environment variables (Clerk publishable key, API URL per environment)
- Set production branch to `main`, staging branch auto-deploy on merge

---

## 9. Cloudinary

- Create a Cloudinary account
- Note cloud name, API key, and API secret
- Add to SSM Parameter Store as SecureString (keys: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) for staging and prod
- Add to `app/api/.env` for local development (not `.env.local` — dotenv loads `.env` only)
- Images are stored under `{env}/recipe-photo/` where env is `local`, `staging`, or `prod` (mapped from `NODE_ENV`)
- Wired into Lambda via `infra/lambda_api.tf` SSM data sources

---

## 10. Firecrawl (deferred)

- Not needed at launch — Playwright handles scraping in `job/scraper`
- Add Firecrawl if/when Playwright proves insufficient for specific sites

---

## 10. Grafana Cloud

- Create Grafana Cloud stack
- Note OTLP endpoint and API key
- Add to SSM Parameter Store
- OpenTelemetry SDK configured in `app/api`, `app/web`, and `job/*` to push to this endpoint

---

## Critical Path

The longest chain — start here first:

```
Domain → Cloudflare (nameservers) → AWS SES DNS records → SES verification
```

DNS propagation at each step can introduce delays. Everything else can proceed in parallel once Cloudflare is live.
