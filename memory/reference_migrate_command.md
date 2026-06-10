---
name: reference_migrate_command
description: Command to run Flyway migrations locally
type: reference
---

Run `./script/migrate_local.sh` from the repo root (`/Users/rebecca/work/repos/kitchenshelf`).

The script reads `DATABASE_URL` from `.env.local` and constructs the Flyway args automatically. Only works against the local database.
