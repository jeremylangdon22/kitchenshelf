---
name: Invoke /post-prod after prod release
description: Always run /post-prod after pushing a prod tag to surface backwards-compat cleanup items
type: feedback
---

Always invoke `/post-prod` after pushing a prod tag.

**Why:** Backwards-compat columns and code are left in place across deploys, then silently forgotten. Running `/post-prod` surfaces them while the context is fresh — right after the deploy that makes cleanup safe.

**How to apply:** After `git tag vX.Y.Z && git push origin vX.Y.Z`, invoke `/post-prod` before moving on to the next feature.
