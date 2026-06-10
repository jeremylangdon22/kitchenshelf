---
name: feedback_always_opentofu
description: Never offer "OpenTofu or manually in the console?" — always OpenTofu for infra changes
metadata:
  type: feedback
---

Always use OpenTofu for all infrastructure changes — never offer the AWS console or CLI as an alternative.

**Why:** User corrected this directly when asked "want me to write the OpenTofu config or create it manually in the console?" — the answer is always OpenTofu.

**How to apply:** Don't present "manual vs IaC" as a choice. Just write the OpenTofu config.
