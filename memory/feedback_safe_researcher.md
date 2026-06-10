---
name: feedback-safe-researcher
description: Use /safe-researcher to offload research (internal or external) rather than doing it inline
metadata:
  type: feedback
---

Use the `/safe-researcher` agent for any non-trivial research — evaluating libraries, exploring unfamiliar APIs, deep-diving into internal code areas. This applies to both external (third-party) and internal (codebase) research.

**Why:** Keeps the main context lean. Deep inline research balloons context and makes the conversation harder to follow.

**How to apply:** When a task requires more than a quick lookup — anything that would take 3+ searches or reads to answer — spawn a safe-researcher instead of doing it inline.
