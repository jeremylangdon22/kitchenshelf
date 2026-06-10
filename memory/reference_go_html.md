---
name: go.html quick-launch menu
description: Browser-based dev menu at repo root — local URLs, run commands, test commands, deploy shortcuts
type: reference
---

`go.html` at the repo root is a browser-based quick-launch menu with copy buttons for:
- Local app URLs and run commands (www, app, admin, api, db)
- ngrok inspector link (localhost:4040) — shows live tunnel URL when ngrok is running alongside `pnpm dev`
- Test commands (unit, integration)
- Staging and prod URLs, redeploy triggers, env sync
- GitHub shortcuts (commits, staging vs prod compare)

Keep it up to date when adding new apps, scripts, ports, or environments.
