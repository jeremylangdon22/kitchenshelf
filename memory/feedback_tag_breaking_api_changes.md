---
name: Tag and push when making breaking API changes
description: Always tag a prod release when adding new tRPC procedures or removing old ones
type: feedback
---

Tag and push to prod (`git tag vX.Y.Z && git push && git push origin vX.Y.Z`) whenever a change adds or removes tRPC procedures, not just when explicitly asked.

**Why:** Vercel auto-deploys on every push to main; the Lambda API only deploys on version tags. A new procedure on the frontend with no matching Lambda deploy causes a runtime error in prod ("No procedure on path ..."). Caught with `recipe.importFromReference` in April 2026.

**How to apply:** Any time a tRPC router gains or loses a procedure, treat that commit as requiring a prod tag. This holds until Vercel is configured to wait for the Lambda deploy (requires Vercel Pro — see project_vercel_deploy_ordering.md).
