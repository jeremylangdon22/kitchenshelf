---
title: Activity Logging
updated: 2026-04-22
---

# Activity Logging

Chef activity is recorded in the `chef_event` table as mutations complete. Chef-initiated events respect the chef's `log_level` setting (`normal` or `verbose`), checked at mutation time via `getLogLevel()`. Admin-initiated mutations bypass the log level and are always recorded, with `actor: 'admin'` and `admin_handle` in the event metadata. The activity log is visible per-chef on the admin chef detail page.

```mermaid
sequenceDiagram
    participant Chef as Chef (browser)
    participant API as api (tRPC)
    participant DB as Postgres
    participant Admin as Admin (browser)
    participant AdminApp as admin (Next.js)

    %% ── Chef-initiated always-logged event ──────────────────────────────────
    Note over Chef,DB: Chef creates / updates / deletes an item or recipe (always logged)
    Chef->>API: chef.createItem / recipe.create / etc.
    API->>DB: INSERT/UPDATE/DELETE
    API->>DB: logChefEvent(event_type, metadata)
    DB-->>API: ok
    API-->>Chef: { success: true }

    %% ── Chef-initiated verbose-only event ───────────────────────────────────
    Note over Chef,DB: Chef edits ingredient / sets low level / suppresses item (verbose only)
    Chef->>API: chef.setItemLow / recipe.addIngredient / etc.
    API->>DB: INSERT/UPDATE
    API->>DB: SELECT value FROM chef_setting WHERE chef_id AND key = 'log_level'
    DB-->>API: 'normal' | 'verbose'
    alt log_level = verbose
        API->>DB: logChefEvent(event_type, metadata)
    end
    API-->>Chef: { success: true }

    %% ── Admin-initiated event (always logged) ───────────────────────────────
    Note over Admin,DB: Admin changes chef settings or item data (always logged with actor)
    Admin->>AdminApp: toggle log level / suppress item / etc.
    AdminApp->>API: admin.setChefSetting / admin.setItemSuppression / etc.
    API->>DB: INSERT/UPDATE
    API->>DB: logChefEvent(event_type, { …metadata, actor: 'admin', admin_handle })
    Note over API: no log_level check — admin events always write
    API-->>AdminApp: { success: true }

    %% ── Admin views log ─────────────────────────────────────────────────────
    Admin->>AdminApp: open chef detail page
    AdminApp->>API: admin.listChefEvents({ externalUid })
    API->>DB: SELECT chef_event WHERE chef_id ORDER BY created_at DESC LIMIT 200
    DB-->>API: events[]
    API-->>AdminApp: events[]
    AdminApp-->>Admin: activity log — timestamp | category | action + metadata
    Note over AdminApp: verbose-only events labelled; admin events show "via admin (handle)"
```

## Log levels

| Level | What gets logged |
|---|---|
| `normal` (default) | Meaningful state changes: item/recipe create, update, delete; staple set; reference saved/deleted; login/logout; account created; chef_setting_set |
| `verbose` | Everything above + ingredient/step edits, low-level changes, suppression changes |

## Event categories

| Category | Events |
|---|---|
| Auth | `account_created`, `logged_in`, `logged_out` |
| Food | `item_created`, `item_updated`, `item_deleted`, `item_suppression_set` |
| Pantry | `item_staple_set`, `item_low_level_set` |
| Reference | `reference_saved`, `reference_deleted` |
| Settings | `chef_setting_set` |
| Recipe | `recipe_created`, `recipe_updated`, `recipe_deleted`, `recipe_edited` |

## Key files

| File | Role |
|---|---|
| `lib/db/src/events.ts` | `ChefEventType` constants, `logChefEvent()` helper |
| `app/api/src/lib/log-level.ts` | `getLogLevel()` — queries `chef_setting` for the chef's log level |
| `app/api/src/routers/chef.ts` | Food item and pantry event logging |
| `app/api/src/routers/recipe.ts` | Recipe event logging |
| `app/api/src/routers/admin.ts` | Admin-initiated event logging (always, with actor metadata) |
| `app/api/src/webhooks/clerk.ts` | Auth event logging (`session.created` → LOGGED_IN, `session.ended` → LOGGED_OUT) |
| `app/admin/app/(admin)/chefs/[uid]/page.tsx` | Activity log display with verbose labels and actor attribution |
| `doc/ACTIVITY_LOGGING.md` | Full event table, log level rules, adding new events checklist |
