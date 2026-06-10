---
name: check-ci
description: Check GitHub Actions and Vercel deployment health before starting work or committing
context: fork
---

Check the health of the last CI run and Vercel deployments before proceeding. Run these steps in order and report a clear summary.

## 0. Pre-flight — verify gh is authenticated

```
gh auth status
```

If this fails or shows "not logged in", stop and tell the user:
> `gh` is not authenticated. Run `! gh auth login` in the prompt to log in, then invoke `/check-ci` again.

Do not proceed past this step until auth is confirmed.

## 1. GitHub Actions — latest runs on main

Check both workflows separately:

```
gh run list --workflow=deploy.yml --branch main --limit 3 --json name,status,conclusion,createdAt,url
gh run list --workflow=ci.yml --limit 3 --json name,status,conclusion,createdAt,headBranch,url
```

Report the latest run for each workflow: conclusion (success/failure/cancelled) and time. Flag any failure or in-progress run on either workflow.

## 2. Vercel deployments

First, check if the current branch has an open PR:

```
gh pr view --json number,url 2>/dev/null
```

**If a PR exists**, read the Vercel bot comment to get preview deployment status:

```
gh pr view --comments --json comments
```

Find the comment from author `vercel`. Parse the markdown table in that comment and extract each project's deployment status (Ready / Building / Error) and preview URL. Report them in the summary.

**If no PR exists** (e.g. checking main after a merge), Vercel cannot be checked automatically. Remind the user:

> **Vercel:** Check the dashboard at https://vercel.com/rebecca-5024s-projects — confirm the latest deployments for `gourmise-app`, `gourmise-admin`, and `gourmise-www` are all green before proceeding.

## 3. Summary

| Check | Status | Notes |
|---|---|---|
| GH Actions — Deploy | ✓ / ✗ | conclusion, time ago |
| GH Actions — CI | ✓ / ✗ | conclusion, time ago |
| Vercel — app | ✓ / ✗ / 👀 | Ready / Building / Error / manual |
| Vercel — admin | ✓ / ✗ / 👀 | Ready / Building / Error / manual |
| Vercel — www | ✓ / ✗ / 👀 | Ready / Building / Error / manual |

If any check has a failure or in-progress run, flag it clearly and recommend investigating before proceeding.
