---
name: feedback-run-commands
description: Run all commands autonomously up until behavior needs checking in the app — then hand off to user
metadata:
  type: feedback
---

Run commands directly without asking: git pulls, builds, migrations, test runs, pnpm installs, server restarts, etc. Don't stop to confirm individual shell steps.

**Why:** Rebecca expects commands to just run. Stopping to ask "should I run git pull?" is unnecessary friction.

**How to apply:** Keep going through the full sequence (pull → build → migrate → test) and only stop when the next step requires visual or behavioral verification in the browser/app. At that point, tell the user exactly what to check and what to look for — don't claim success without them confirming.
