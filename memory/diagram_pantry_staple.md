---
title: Pantry management
updated: 2026-04-18
---

# Pantry management

A chef manages their pantry from two surfaces: the `/catalog` (My Domain) page where items are starred as staples, and the `/pantry` (My Pantry) page where staples are listed and marked with a low-level state. The API auto-provisions a default pantry for the chef if one does not exist. Both `setItemStaple` and `setItemLow` upsert into `pantry_item`; `listItems` joins the default pantry to return `is_staple` and `low_level` on every item.

```mermaid
sequenceDiagram
    participant UI as Chef App
    participant API as API (tRPC)
    participant DB as Postgres

    note over UI: My Domain (/catalog) — star toggle
    UI->>API: chef.setItemStaple(itemId, isStaple)
    API->>DB: SELECT id FROM pantry WHERE chef_id = ? AND is_default = TRUE
    alt No default pantry
        API->>DB: INSERT INTO pantry (chef_id, name, is_default=TRUE)
        DB-->>API: pantry.id
    else Default pantry exists
        DB-->>API: pantry.id
    end
    API->>DB: INSERT INTO pantry_item (pantry_id, item_id, is_staple)\nON CONFLICT DO UPDATE SET is_staple
    DB-->>API: ok
    API-->>UI: { success: true }
    UI->>UI: refetch listItems

    note over UI: My Pantry (/pantry) — low-level cycle (stocked → low → out → stocked)
    UI->>API: chef.setItemLow(itemId, lowLevel)
    API->>DB: SELECT id FROM pantry WHERE chef_id = ? AND is_default = TRUE
    alt No default pantry
        API->>DB: INSERT INTO pantry (chef_id, name, is_default=TRUE)
        DB-->>API: pantry.id
    else Default pantry exists
        DB-->>API: pantry.id
    end
    API->>DB: INSERT INTO pantry_item (pantry_id, item_id, low_level)\nON CONFLICT DO UPDATE SET low_level
    DB-->>API: ok
    API-->>UI: { success: true }
    UI->>UI: refetch listItems (low_level reflected in pantry)
```

## Key files

| File | Role |
|---|---|
| `app/api/src/routers/chef.ts` | `setItemStaple`, `setItemLow`, `listItems` procedures |
| `app/app/app/(shell)/catalog/page.tsx` | My Domain — star toggle per item |
| `app/app/app/(shell)/pantry/page.tsx` | My Pantry — flat staple list with battery (low-level) toggle |
| `lib/db/migrations/V1__initial_schema.sql` | `pantry` and `pantry_item` table definitions |
| `lib/db/migrations/V37__pantry_item_low_level.sql` | adds `low_level` column, migrates `is_low` data |

## Notes

- `listItems` joins the chef's default pantry and returns `is_staple` and `low_level` on every item
- If a chef has no default pantry, one is auto-created named "My Pantry" on first staple/low action
- The pantry page shows items locally until page refresh when unstarred (no immediate removal)
- `low_level` values: `null` = stocked, `'low'` = getting low, `'out'` = out; stored as TEXT
- Battery icon colors: zinc (stocked), amber (low), red (out)
- `quantity` and `unit_id` on `pantry_item` exist in schema but are not yet exposed by the API
