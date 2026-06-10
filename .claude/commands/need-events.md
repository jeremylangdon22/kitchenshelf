---
name: need-events
description: Review the current changes and determine whether new event logging is needed before committing
context: fork
---

Review the changes made since the last commit and answer: **is new event logging needed?**

## Steps

1. Run `git diff HEAD` to see what has changed.
2. For each changed API mutation, consider:
   - Does it represent a user action that should be visible in the activity log?
   - Is it already covered by an existing `logChefEvent` call?
   - Should it be logged always (normal mode) or only in verbose mode?
3. Cross-reference `doc/ACTIVITY_LOGGING.md` for the full event table and the rules for what belongs at each log level.
4. Give a clear recommendation:
   - **Yes, logging needed** — name the mutation, suggest the event type, and whether it should be gated on verbose
   - **No logging needed** — briefly explain why (e.g. read-only query, reorder/cosmetic change, admin-only operation, already covered)

## Log level guidance

- **Always log**: meaningful state changes the chef initiated (create, delete, significant updates)
- **Verbose only**: high-frequency or low-signal changes (level resets, unsuppressing, ingredient edits within a recipe)
- **Never log**: reordering, read queries, admin-initiated changes (those go in admin logs if needed)

Be direct. If logging is needed, say so and describe it concisely.
