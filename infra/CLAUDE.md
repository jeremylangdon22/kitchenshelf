# Infrastructure

## OpenTofu

Always use OpenTofu (`infra/`) for infrastructure changes — not the AWS console or CLI one-offs. This keeps state in sync and changes reviewable.

- State bucket: `gourmise-terraform-state` (us-west-2), lock table: `gourmise-terraform-locks`
- **Always init with backend flags before applying locally** — without them Tofu silently uses local state:
  ```
  tofu -chdir=infra init -reconfigure \
    -backend-config="bucket=gourmise-terraform-state" \
    -backend-config="key=kitchenshelf/{env}/terraform.tfstate" \
    -backend-config="region=us-west-2" \
    -backend-config="dynamodb_table=gourmise-terraform-locks"
  tofu -chdir=infra apply -var-file={env}.tfvars
  ```

## Cloudflare first

Always leverage Cloudflare before reaching for an AWS or third-party equivalent. Cloudflare is already in front of every subdomain (`proxied = true`) and provides:

- **Rate limiting** — use Cloudflare WAF rules before adding API Gateway or other rate limiters
- **DDoS / bot protection** — Turnstile, Bot Fight Mode, JS challenge rules
- **SSL termination** — Cloudflare terminates TLS; origins use `ssl = "full"` (valid cert required on origin, but not necessarily matching the public hostname)
- **Custom domains** — Cloudflare CNAME proxying means origins don't need their own custom domain support (e.g., Lambda Function URLs can't be used this way — the Host header won't match — but API Gateway custom domains, ALBs, and Vercel all work fine)

When evaluating infrastructure options, ask "what does Cloudflare already give us?" before adding a new service.

## Vercel environment variables

**Always use `script/sync-env-vercel.ts`** to add or update Vercel env vars. Never use the dashboard or direct API calls.

```
pnpm --filter @gourmise/scripts sync-env-vercel --env prod
pnpm --filter @gourmise/scripts sync-env-vercel --env staging
```

When a new env var is needed, add it to `buildProjectVars()` in the script first, then run it.

## Deployment order

Order defined in `.github/workflows/deploy.yml`:

1. **Migrations** — Flyway runs first against the target database
2. **Lambda packages** — inbound-email and API bundled with esbuild before Terraform (so zips exist on first apply)
3. **Infrastructure** — OpenTofu applied
4. **Lambdas deployed** — `aws lambda update-function-code` for inbound-email and API
5. **Frontends** — Vercel deploys via GitHub integration (currently runs in parallel with the workflow; TODO: disable auto-deploy and trigger explicitly after step 4 for strict ordering)

## Cleanup

At the end of every development phase or migration, **proactively identify and remove orphaned resources** — unused IAM roles, old services, dead Terraform code, stale ECR images, etc. Do not wait to be asked. Unused infrastructure is noise, not just a cost question.
