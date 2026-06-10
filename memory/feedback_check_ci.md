---
name: Pre-commit checklist — all 5 skills required before every commit
description: Always run /need-events, /need-tests, /run-tests, /need-docs, /check-ci before every git commit, no exceptions
type: feedback
---

**After every `git push` to a PR branch**, stop and ask the user to confirm the Vercel preview build is green before starting any new work, running the checklist, or pushing again. Do not proceed with the next change cycle until Vercel is confirmed green. Never push a follow-up commit while Vercel is still building from the previous one.

Before **every** `git commit`, always run all 5 skills in order — without being asked:

1. `/need-events` — do new mutations need event logging?
2. `/need-tests` — are new tests needed?
3. `/run-tests` — do all tests pass?
4. `/need-docs` — do memory diagrams or doc/ need updating?
5. `/check-ci` — are the last CI **and** Deploy workflow runs green, and is Vercel green?

Only commit if all 5 pass.

**Why:** These steps have been skipped in past sessions, causing regressions and broken deploys to go unnoticed. The sequence is non-negotiable — it exists precisely so it runs automatically, not on demand.

**How to apply:** Never call `git commit` until all 5 skills have been invoked and cleared in that session. This applies even for small doc-only changes. When the user says "commit this" or "commit and PR this", run the checklist first — do not commit immediately. The phrase "commit and PR" is not permission to skip steps.
