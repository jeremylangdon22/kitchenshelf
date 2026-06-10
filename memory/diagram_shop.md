---
title: Shop (Grocery List) Workflow
updated: 2026-04-30
---

# Shop (Grocery List) Workflow

The chef adds recipes to their active shop list from any recipe page. The `/shop` page pulls shop items (from `shop_item`) and pantry staples (low/out, from `chef.listItems`) into a unified display. Items are grouped by catalog category. The chef checks items off as they shop; checking toggles a row in `shop_item_status`.

```mermaid
sequenceDiagram
    participant Chef
    participant App as Next.js App
    participant API as tRPC API
    participant Postgres

    Note over Chef,Postgres: Adding a recipe to the shop list

    Chef->>App: Tap "Add to shop" on recipe page
    App->>API: grocery.addRecipe({ recipeExternalUid })
    API->>Postgres: SELECT recipe + recipe_item rows
    API->>Postgres: INSERT shop_recipe (ON CONFLICT DO NOTHING)
    API->>Postgres: INSERT shop_item per recipe_item (ON CONFLICT DO NOTHING)
    API-->>App: { added: N }
    App-->>Chef: Button changes to "Remove from shop"

    Note over Chef,Postgres: Loading the shop page

    Chef->>App: Navigate to /shop
    App->>API: grocery.list (query)
    App->>API: chef.listItems (query)
    API->>Postgres: SELECT shop_item JOIN recipe_item JOIN item JOIN recipe<br/>LEFT JOIN shop_item_status<br/>GROUP BY item_id
    API-->>App: items[] with recipe contributions + is_checked
    API->>Postgres: SELECT pantry_item WHERE low_level IS NOT NULL
    API-->>App: allItems[] with is_staple + low_level
    App->>App: Merge: staples (low/out) + shop items, dedup, sort by category
    App-->>Chef: Unified shopping list grouped by category

    Note over Chef,Postgres: Checking off an item

    Chef->>App: Tap checkbox for item
    App->>API: grocery.toggleItem({ itemId })
    API->>Postgres: SELECT shop_item_status WHERE shop_id + item_id
    alt currently purchased
        API->>Postgres: DELETE shop_item_status
    else active
        API->>Postgres: INSERT shop_item_status (status='purchased') ON CONFLICT UPDATE
    end
    API-->>App: { success: true }
    App->>App: invalidate grocery.list → re-render with strike-through

    Note over Chef,Postgres: Removing a recipe

    Chef->>App: Tap "Remove from shop" on recipe page
    App->>API: grocery.removeRecipe({ recipeExternalUid })
    API->>Postgres: DELETE shop_recipe
    API->>Postgres: DELETE shop_item WHERE recipe_item_id IN (recipe's items)
    API->>Postgres: DELETE shop_item_status WHERE item no longer on shop
    API-->>App: { success: true }
```

## Key files

| File | Role |
|---|---|
| `app/app/app/(shell)/shop/page.tsx` | Shop page UI — unified list, battery icons, star toggle, check-off |
| `app/api/src/routers/grocery.ts` | tRPC groceryRouter — list, toggleItem, addRecipe, removeRecipe |
| `app/api/src/routers/recipe.ts` | Keeps shop_item in sync when recipe ingredients are added/updated/deleted |
| `lib/db/migrations/V50__restructure_shop_item.sql` | Migration that introduced shop_item_status and provenance FKs |

## Notes

- `shop_item` has one row per `recipe_item`, not per `item` — multiple recipes contributing the same item each get a row
- `shop_item_status` is keyed by `(shop_id, item_id)` — one status per logical display unit
- Pantry staples (low/out) are currently merged client-side; `shop_item` rows with `pantry_item_id` are not yet created
- tRPC namespace is still `grocery.*`; rename to `shop.*` is a planned follow-up
- `recipe.delete` mirrors `removeRecipe` cleanup — soft-deleting a recipe removes its `shop_recipe`, `shop_item`, and orphaned `shop_item_status` rows from the chef's active shop
