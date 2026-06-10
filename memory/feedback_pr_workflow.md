---
name: feedback-pr-workflow
description: All work on feature branches, PRs with squash merge, /ultrareview after CI — never commit directly to main
metadata:
  type: feedback
---

All development happens on feature branches — never commit directly to `main`.

**Why:** Enables independent PR review via `/ultrareview` (fresh multi-agent cloud review with no session context), keeps `main` history clean, and makes staging deploys intentional (merge = deploy).

**How to apply:**
1. Start every task with `git checkout -b <short-description>`
2. Commit freely on the branch during development
3. Run pre-commit checklist (`/need-events` → `/need-tests` → `/run-tests` → `/need-docs` → smoke test)
4. `git diff main` (not `git diff HEAD`) to review the full PR scope before opening
5. `gh pr create` to open the PR
6. Run `/check-ci` after opening, then spawn the `pr-review` agent with the PR diff for an independent cold-start review — address findings before merging
7. `/ultrareview` is available for a deeper multi-agent cloud pass but is intensive — use selectively, not on every PR
7. **Squash merge** — one clean commit per PR on `main`

Squash merge rationale: branches accumulate noisy WIP commits; squash gives `main` a readable, bisectable history. Full branch history is preserved on GitHub.

Note: the agent is defined in `.claude/agents/pr-review.md` (renamed from `code-reviewer`). Spawn it after every PR with the diff as context. `/ultrareview` is a heavier optional pass — not a replacement for `pr-review`.

**Merge quickly — keep `main` current.** Rebecca runs her local dev server from `main`. Merge each PR as soon as it's reviewed and findings are addressed — don't leave PRs open. After merging, she pulls and restarts locally. This means there should rarely be more than one open PR at a time.
