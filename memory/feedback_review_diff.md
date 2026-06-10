---
name: Review diff before committing
description: Always show the user the git diff and get their sign-off before running the pre-commit checklist
type: feedback
---

Before running any pre-commit skills or creating a commit, run `git diff HEAD` and walk through the changes with the user. Wait for explicit confirmation before proceeding.

**Why:** Rebecca wants to review what's actually changing before it gets committed — not just trust that the edits matched the plan.

**How to apply:** After finishing all code changes, show the diff (or offer to show it) and wait for a thumbs-up before moving to /need-events and the rest of the checklist. After /check-ci, always ask the user to manually test the affected apps before committing — don't proceed to the commit until they confirm.
