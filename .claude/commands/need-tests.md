---
name: need-tests
description: Review the current changes and determine whether new tests are needed before committing
context: fork
---

Review the changes made since the last commit and answer: **are new tests needed?**

## Steps

1. Run `git diff HEAD` to see what has changed.
2. For each changed file, consider:
   - Does it introduce new business logic, a new API procedure, or a new data transformation?
   - Does it fix a bug that could have been caught by a test?
   - Is there already test coverage for the affected code path?
3. Give a clear recommendation:
   - **Yes, tests needed** — describe specifically what should be tested and where (unit vs integration, which file)
   - **No tests needed** — briefly explain why (e.g. UI-only change, config, styling, memory update)

Be direct. If tests are needed, say so and describe them concisely. Don't add tests for things already covered.
