# Activity Logging

Chef activity is recorded in the `chef_event` table. Each event has a type, optional metadata, and a timestamp. The log is visible per-chef in the admin app.

## Log levels

Each chef has a `log_level` setting (default: `normal`). Admins can toggle it to `verbose` to capture more granular activity. The setting is stored in `chef_setting` and checked at mutation time via `getLogLevel()` in `app/api/src/lib/log-level.ts`.

## Events

| Category | Event type | Action | Logged when |
|---|---|---|---|
| Auth | `account_created` | Account created | Always |
| Auth | `logged_in` | Logged in | Always (Clerk `session.created` webhook) |
| Auth | `logged_out` | Logged out | Always (Clerk `session.ended` webhook) |
| Food | `item_created` | Added | Always |
| Food | `item_updated` | Updated | Always |
| Food | `item_deleted` | Deleted | Always |
| Food | `item_suppression_set` | Suppression set | Verbose only |
| Pantry | `item_staple_set` | Staple set | Always |
| Pantry | `item_low_level_set` | Level set | Verbose only |
| Reference | `reference_saved` | Saved | Always |
| Reference | `reference_deleted` | Deleted | Always |
| Settings | `chef_setting_set` | Setting changed | Always |
| Recipe | `recipe_created` | Created | Always |
| Recipe | `recipe_updated` | Updated | Always |
| Recipe | `recipe_deleted` | Deleted | Always |
| Recipe | `recipe_edited` | Edited | Verbose only (ingredient/step add, update, delete) |
| Grocery | `grocery_item_added` | Item added manually | Verbose only |
| Grocery | `grocery_item_removed` | Item removed | Verbose only |
| Grocery | `grocery_recipe_added` | Recipe added to list | Always |

## Actor metadata

When a change is made via the admin app, events include `actor: 'admin'` and `admin_handle` in their metadata. The activity log displays this as `· via admin (handle)` next to the event detail. Admin-initiated events are always logged regardless of the chef's log level setting.

## Adding new events

When adding a new mutation to the API:

1. Add the event type constant to `lib/db/src/events.ts` and rebuild (`pnpm --filter @gourmise/db build`)
2. Call `logChefEvent(sql, chefId, ChefEventType.X, metadata)` in the mutation
3. Gate on `getLogLevel` if the event is verbose-only
4. Add the type to `EVENT_CATEGORY`, `EVENT_ACTION`, and `isVerboseOnly` in `app/admin/app/(admin)/chefs/[uid]/page.tsx`
5. Update this file

## Key files

| File | Purpose |
|---|---|
| `lib/db/src/events.ts` | `ChefEventType` constants and `logChefEvent()` helper |
| `lib/db/src/settings.ts` | `CHEF_SETTINGS` registry including `log_level` |
| `lib/db/migrations/V10__chef_event.sql` | `chef_event` table schema |
| `lib/db/migrations/V38__chef_setting.sql` | `chef_setting` table schema |
| `lib/db/migrations/R__seed_chef_settings.sql` | Seeds default settings for all chefs |
| `app/api/src/lib/log-level.ts` | `getLogLevel()` shared helper |
| `app/api/src/routers/chef.ts` | Food item and pantry event logging |
| `app/api/src/routers/recipe.ts` | Recipe event logging |
| `app/api/src/webhooks/clerk.ts` | Auth event logging (login/logout) |
| `app/admin/app/(admin)/chefs/[uid]/page.tsx` | Activity log display |
