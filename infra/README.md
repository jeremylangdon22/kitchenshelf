# Infrastructure

Terraform manages AWS and Cloudflare infrastructure for Gourmise.

## Prerequisites

- AWS CLI configured with appropriate credentials
- Terraform >= 1.6.0
- S3 bucket for Terraform state: `gourmise-terraform-state-377377250826-us-west-2-an`
- DynamoDB table for state locking: `gourmise-terraform-locks`

## Deploy

```bash
tofu init \
  -backend-config="bucket=gourmise-terraform-state-377377250826-us-west-2-an" \
  -backend-config="key=kitchenshelf/{env}/terraform.tfstate" \
  -backend-config="region=us-west-2" \
  -backend-config="dynamodb_table=gourmise-terraform-locks"

tofu apply \
  -var="env=dev" \
  -var="cloudflare_zone_id=YOUR_ZONE_ID"
```

The Cloudflare Zone ID is found in the Cloudflare dashboard → gourmise.net → Overview (right sidebar).

## GitHub Actions secrets required

| Secret | Description |
|---|---|
| `AWS_DEPLOY_ROLE_ARN` | IAM role ARN assumed via OIDC for deployments |
| `TF_STATE_BUCKET` | S3 bucket for Terraform state |
| `TF_LOCK_TABLE` | DynamoDB table for Terraform state locking |
| `CLOUDFLARE_ZONE_ID` | Cloudflare Zone ID for gourmise.net |

## SSM Parameters (set manually before first deploy)

These are not managed by Terraform — set them once per environment via the AWS console or CLI:

```bash
# Database connection string
aws ssm put-parameter \
  --name "/gourmise/dev/database_url" \
  --type "SecureString" \
  --value "postgresql://..." \
  --region us-west-2

# Cloudflare API token (scoped to gourmise.net zone — Edit DNS + Zone Settings)
aws ssm put-parameter \
  --name "/gourmise/dev/cloudflare_api_token" \
  --type "SecureString" \
  --value "your-cloudflare-api-token" \
  --region us-west-2
```

| Path | Description |
|---|---|
| `/gourmise/{env}/database_url` | PostgreSQL connection string |
| `/gourmise/{env}/cloudflare_api_token` | Cloudflare API token (Edit DNS + Zone Settings) |

## Cloudflare plan constraints

The following features are **not managed by Terraform** due to plan limitations:

| Feature | Where to manage |
|---|---|
| Bot Fight Mode | Cloudflare dashboard → Security → Bots |
| robots.txt blocking for app/admin | Handled in Next.js app via `app/robots.ts` |
| Waitlist rate limit | Free plan only supports 1 rate limit rule; add manually if plan upgrades |

## Terraform variables to fill in

These have placeholder defaults and should be overridden once real values are available:

| Variable | Where to find it | When |
|---|---|---|
| `cloudflare_zone_id` | Cloudflare dashboard → gourmise.net → Overview | Now |
| `ses_dkim_tokens` | AWS Console → SES → Verified Identities → gourmise.net → DKIM | After SES domain verification |
| `vercel_cname_www/app/admin/staging` | Vercel dashboard → project → Domains | After Vercel projects created |

## Importing existing Cloudflare resources

Three resources already exist in Cloudflare and must be imported before running `tofu apply`:

```bash
# 1. Apex redirect (Page Rule: gourmise.net → www.gourmise.net)
# Find PAGE_RULE_ID in Cloudflare dashboard → gourmise.net → Rules → Page Rules
tofu import cloudflare_page_rule.apex_redirect ZONE_ID/PAGE_RULE_ID

# 2. robots.txt Transform Rule
# Find RULESET_ID via Cloudflare API or dashboard → Rules → Transform Rules
tofu import cloudflare_ruleset.robots ZONE_ID/RULESET_ID

# 3. Bot Fight Mode is part of cloudflare_bot_management — no import needed,
#    Terraform will reconcile the existing setting on first apply.
```

## After first deploy

### SES domain verification
Go to AWS Console → SES → Verified Identities → gourmise.net and initiate domain verification.
AWS will provide 3 DKIM tokens — update `var.ses_dkim_tokens` in your tfvars and re-apply.

### Turnstile
After `tofu apply`, the Turnstile site key is in the outputs:
```bash
tofu output turnstile_site_key
```
Add this to the frontend env as `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.

The secret key (for server-side verification) should be stored in SSM:
```bash
tofu output -raw turnstile_secret_key | \
  xargs -I{} aws ssm put-parameter \
    --name "/gourmise/dev/turnstile_secret_key" \
    --type "SecureString" \
    --value "{}" \
    --region us-west-2
```
