---
name: run-tests
description: Run all tests (unit + integration) via ./script/test_local.sh and report results
---

Run all tests and report results.

```
./script/test_local.sh
```

Report a summary:
- How many test files and tests passed
- Any failures with the error message
- If all pass: confirm total count and give the all-clear
- If any fail: stop and surface the failure clearly before proceeding with a commit
