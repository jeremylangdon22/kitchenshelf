---
title: Admin Workflows
updated: 2026-05-30 (8)
---

# Admin Workflows

The admin app (`admin.gourmise.net`) is a separate Next.js app gated by two layers: Clerk session (middleware) and `is_admin = TRUE` in the chef table (tRPC `adminProcedure`). From it, admins can activate waitlist entries, browse and manage chefs, maintain the platform food item catalogue, adjust per-chef settings, view the chef activity log, and browse the interactive API docs. Admin-initiated mutations are always logged to `chef_event` regardless of the chef's log level, with `actor: 'admin'` and `admin_handle` in the event metadata.

## Auth check

```mermaid
sequenceDiagram
    participant Admin as Admin (browser)
    participant Clerk as Clerk
    participant AdminApp as admin (Next.js)
    participant API as api (tRPC)
    participant DB as Postgres

    Admin->>AdminApp: navigate to admin.gourmise.net
    AdminApp->>Clerk: auth.protect() (middleware)
    alt not signed in
        Clerk-->>Admin: redirect to sign-in
    else signed in
        Clerk-->>AdminApp: userId

        Note over AdminApp: (admin) layout mounts
        AdminApp->>API: admin.checkAccess()
        API->>DB: SELECT chef WHERE external_clerk_uid = userId
        DB-->>API: chef { is_admin }
        alt is_admin = false
            API-->>AdminApp: FORBIDDEN
            AdminApp-->>Admin: "Not authorized" error page
        else is_admin = true
            API-->>AdminApp: { ok: true }
            AdminApp-->>Admin: admin shell (Waitlist / Chefs / Catalog / API Docs)
        end
    end
```

## Waitlist activation

```mermaid
sequenceDiagram
    participant Admin as Admin (browser)
    participant AdminApp as admin (Next.js)
    participant API as api (tRPC)
    participant DB as Postgres

    Admin->>AdminApp: navigate to /waitlist
    AdminApp->>API: admin.listWaitlist()
    API->>DB: SELECT waitlist WHERE activated_at IS NULL ORDER BY joined_at DESC
    DB-->>API: waitlist[]
    API-->>AdminApp: entries[]
    AdminApp-->>Admin: table — Name, Email, Note, Join Date, Status

    Admin->>AdminApp: click "Activate" on an entry
    AdminApp->>API: admin.activateWaitlist({ externalUid })
    API->>DB: UPDATE waitlist SET activated_at = NOW()
    DB-->>API: ok
    API-->>AdminApp: { success: true }
    AdminApp->>API: admin.listWaitlist() (refetch)
    API-->>AdminApp: updated list
    AdminApp-->>Admin: row removed from table
```

## Chef management

```mermaid
sequenceDiagram
    participant Admin as Admin (browser)
    participant AdminApp as admin (Next.js)
    participant API as api (tRPC)
    participant DB as Postgres

    %% ── List / search ────────────────────────────────────────────────────────
    Admin->>AdminApp: navigate to /chefs
    AdminApp->>API: admin.listChefs()
    API->>DB: SELECT chef (all, ordered by joined_at DESC)
    DB-->>API: chefs[]
    API-->>AdminApp: chefs[]
    AdminApp-->>Admin: table — name, handle, email, UID, joined, admin badge

    opt Search
        Admin->>AdminApp: type query, submit
        AdminApp->>API: admin.listChefs({ search })
        API->>DB: SELECT chef WHERE name/handle/email/uid ILIKE '%search%'
        DB-->>API: filtered chefs[]
        API-->>AdminApp: filtered list
    end

    %% ── Chef detail ──────────────────────────────────────────────────────────
    Admin->>AdminApp: click "View" on a chef
    AdminApp->>API: admin.getChef({ externalUid })
    API->>DB: SELECT chef WHERE external_uid
    API->>DB: SELECT chef_setting WHERE chef_id
    DB-->>API: chef record + settings map
    AdminApp->>API: admin.listItems({ chefExternalUid })
    AdminApp->>API: admin.listChefEvents({ externalUid })
    API->>DB: SELECT chef_event WHERE chef_id ORDER BY created_at DESC LIMIT 200
    DB-->>API: items[] + events[]
    API-->>AdminApp: all data
    AdminApp-->>Admin: chef detail — metadata, Catalog, Settings (log level toggle), Activity log

    Note over Admin,DB: Food item management on chef detail — see Food Items section below

    opt Change log level
        Admin->>AdminApp: click Normal / Verbose toggle
        AdminApp->>API: admin.setChefSetting({ externalUid, key: 'log_level', value })
        API->>DB: INSERT/UPDATE chef_setting
        API->>DB: logChefEvent(CHEF_SETTING_SET, { key, value, actor: 'admin', admin_handle })
        API-->>AdminApp: { success: true }
        AdminApp->>API: admin.getChef() (refetch)
    end
```

## Food item management

```mermaid
sequenceDiagram
    participant Admin as Admin (browser)
    participant AdminApp as admin (Next.js)
    participant API as api (tRPC)
    participant DB as Postgres

    %% ── Platform items ───────────────────────────────────────────────────────
    Admin->>AdminApp: navigate to /catalog → Platform tab
    AdminApp->>API: admin.listItems({ search? })
    API->>DB: SELECT item WHERE chef_id IS NULL (seeded items)
    DB-->>API: items[] (hierarchical: category → subcategory → item)
    API-->>AdminApp: tree
    AdminApp-->>Admin: collapsible tree with item counts

    opt Create item
        Admin->>AdminApp: click "+ Add", fill name + parent
        AdminApp->>API: admin.createItem({ name, parentId, chefExternalUid? })
        API->>DB: INSERT item
        opt chef-owned item
            API->>DB: logChefEvent(ITEM_CREATED, { name, path, actor: 'admin', admin_handle })
        end
        API-->>AdminApp: { id }
    end

    opt Edit item
        Admin->>AdminApp: click edit, change fields, save
        AdminApp->>API: admin.updateItem({ id, name, … })
        Note over API: seeded items — name edits blocked
        API->>DB: UPDATE item
        opt chef-owned item
            API->>DB: logChefEvent(ITEM_UPDATED, { item_id, actor: 'admin', admin_handle })
        end
        API-->>AdminApp: { success: true }
    end

    opt Delete item
        Admin->>AdminApp: click delete
        AdminApp->>API: admin.deleteItem({ id })
        Note over API: blocked if seeded or used in a recipe ingredient
        API->>DB: DELETE item
        opt chef-owned item
            API->>DB: logChefEvent(ITEM_DELETED, { name, path, actor: 'admin', admin_handle })
        end
        API-->>AdminApp: { success: true }
    end

    %% ── Chef suppression ─────────────────────────────────────────────────────
    Admin->>AdminApp: open chef detail → Catalog section
    AdminApp->>API: admin.listItems({ chefExternalUid })
    API->>DB: SELECT item + chef_item (suppression) WHERE chef_id = chefId
    DB-->>API: items + suppressed flags
    API-->>AdminApp: tree with suppressed items highlighted

    opt Suppress / unsuppress single item
        Admin->>AdminApp: toggle suppression on an item
        AdminApp->>API: admin.setItemSuppression({ chefExternalUid, itemId, suppress })
        API->>DB: UPSERT chef_item
        API->>DB: logChefEvent(ITEM_SUPPRESSION_SET, { name, suppressed, actor: 'admin', admin_handle })
        Note over API: always logged regardless of chef log_level
        API-->>AdminApp: { success: true }
    end

    opt Bulk suppress category
        Admin->>AdminApp: click "Suppress all" on a category
        AdminApp->>API: admin.setItemSuppressionBulk({ chefExternalUid, itemIds[], suppress })
        API->>DB: UPSERT chef_item (unnest batch)
        API->>DB: logChefEvent(ITEM_SUPPRESSION_SET, { count, suppressed, actor: 'admin', admin_handle })
        API-->>AdminApp: { success: true }
    end
```

## Key files

| File | Role |
|------|------|
| `app/admin/middleware.ts` | Clerk `auth.protect()` — blocks unauthenticated requests |
| `app/admin/app/(admin)/layout.tsx` | Second auth gate — calls `admin.checkAccess`, shows error if not admin |
| `app/admin/app/(admin)/AdminShell.tsx` | Nav bar — Waitlist, Chefs, Catalog, Sign Out |
| `app/admin/app/(admin)/page.tsx` | Redirects to `/waitlist` |
| `app/admin/app/(admin)/waitlist/page.tsx` | Waitlist page |
| `app/admin/app/(admin)/chefs/page.tsx` | Chef list + search |
| `app/admin/app/(admin)/chefs/[uid]/page.tsx` | Chef detail — metadata, food items, settings, activity log |
| `app/admin/app/(admin)/catalog/page.tsx` | Platform food items, chef usage, suppression aggregate views |
| `app/admin/app/(admin)/api-docs/page.tsx` | Swagger UI — fetches Clerk token and injects it into every API request |
| `app/api/src/routers/admin.ts` | All admin tRPC procedures |
| `app/api/src/trpc.ts` | `adminProcedure` — enforces `ctx.chef.isAdmin` |
| `lib/db/src/events.ts` | `ChefEventType` constants, `logChefEvent()` helper |
| `doc/ACTIVITY_LOGGING.md` | Full event table, log level rules, actor metadata convention |

## Notes

- The `/api-docs` page embeds Swagger UI (`swagger-ui-react`) and auto-refreshes the Clerk JWT every 55 s via a `requestInterceptor`, so admins can call API endpoints directly without manual token copy-paste; the Authorize button is hidden via a plugin since auth is fully automatic
- `is_admin` is set directly in the DB — there is no self-service or UI-driven admin promotion flow
- Seeded (platform) items cannot be renamed or deleted; only chef-created items can be fully managed
- Item deletions are blocked if the item is referenced by any recipe ingredient
- Suppression hides a platform item from a specific chef's ingredient picker — it does not delete or affect other chefs
- Admin-initiated mutations are always logged (bypass the chef's `log_level` setting) with `actor: 'admin'` and `admin_handle` in metadata
- Chef-initiated events respect `log_level`: `normal` = meaningful state changes only; `verbose` = also logs ingredient edits, level changes, suppression changes
- `chef_setting_set` events (Always) record when an admin changes a chef's settings, including which admin made the change
