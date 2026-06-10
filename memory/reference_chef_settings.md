---
name: Per-chef settings infrastructure
description: Where per-chef settings live and how to add a new one
type: reference
---

Per-chef settings are stored in the `chef_setting` table (`chef_id`, `key`, `value` — all TEXT, composite PK). This is a generic key-value store; each setting is a row.

**Key files:**
- `lib/db/migrations/V38__chef_setting.sql` — table definition
- `lib/db/migrations/R__seed_chef_settings.sql` — seeds defaults for all chefs; add new settings here
- `lib/db/src/settings.ts` — setting definitions (valid values, default, owner, description)
- `app/api/src/routers/admin.ts` — `setChefSetting` mutation (admin-only write); `getChef` returns all settings as `Record<string, string>`
- `app/admin/app/(admin)/_components/chef-detail-content.tsx` — admin UI for per-chef settings (e.g. log level toggle)

**Current settings:** `log_level` (`normal` | `verbose`, owner: admin)

**To add a new setting:**
1. Add seed row to `R__seed_chef_settings.sql`
2. Define it in `lib/db/src/settings.ts`
3. If the app (not just admin) needs to read it, add a `chef.getSettings` procedure to the app router
4. Add a toggle in `chef-detail-content.tsx` alongside the log level control
