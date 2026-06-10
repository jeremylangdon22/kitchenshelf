---
name: feedback_workflow_changes
description: When editing CI/CD workflow files, verify the package manager and tooling match the repo
type: feedback
---

When editing any `.github/workflows/*.yml` file, always verify that install steps match the actual repo tooling before committing.

**Why:** A deploy.yml had `rush install` (wrong — this repo uses pnpm workspaces) and had been silently failing for multiple CI runs.

**How to apply:** Before touching a workflow file, cross-check the package manager in `package.json` against the install step in the workflow. Fix mismatches as part of the same change. This applies to: install commands, script runners (`npm run` vs `pnpm run`), and any tooling bootstraps.
