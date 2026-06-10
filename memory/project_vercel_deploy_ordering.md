---
name: project_vercel_deploy_ordering
description: Deferred — upgrade Vercel to Pro to fix frontend/API deploy ordering race condition
type: project
---

Vercel auto-deploy fires in parallel with GitHub Actions (Lambda deploy). This creates a race condition where the frontend can go live before the API Lambda is updated.

**Why:** Stay on Hobby plan for now. Accept the race condition since breaking API changes are infrequent.

**When to revisit:** When active users increase or breaking deploys become more frequent.

**How to apply:** When revisiting, the fix is:
1. Upgrade to Vercel Pro ($20/mo)
2. Disable auto-deploy on the `app` project (Settings → Git → Auto-deploy toggle, Pro only)
3. Create deploy hooks for www, app, admin in each environment
4. Store hook URLs as environment-scoped GitHub secrets
5. Replace the "Frontend" no-op step in `.github/workflows/deploy.yml` with: healthz smoke test on the API, then `curl -fsS -X POST` to each deploy hook
