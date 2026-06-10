---
name: feedback_subagent_worktree
description: Subagent worktrees don't inherit in-session changes — brief them explicitly on anything done mid-session
metadata:
  type: feedback
---

When spawning a worktree agent mid-session, it starts from the committed HEAD, not from the current working tree. Any changes made during the session (renames, fixes, new fields) must be explicitly described in the agent prompt — it won't pick them up automatically.

**Why:** The `chef.provisionMe` `email` → `emailAddress` rename was done during the session but the worktree agent reverted it, requiring a manual fix after copying its files back.

**How to apply:** Before spawning a worktree agent, audit what in-session changes exist that the agent needs to know about. Include them explicitly in the prompt (field renames, new files, schema decisions already made).
