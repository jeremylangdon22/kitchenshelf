# Gourmise — Shop (Grocery List) Architecture

## Overview

The shop feature is a shopping list built from the chef's recipe collection and pantry staples. Chefs add recipes to their active shop list; ingredients appear automatically. Low/out pantry staples appear alongside them. The chef checks items off as they shop.

---

## Item Catalog

All purchasable things — food, household, and cooking supplies — live in a single `item` table. The `kind` column controls where items appear:

| kind | examples | available in recipes | available in pantry |
|---|---|---|---|
| `food` | olive oil, eggs, garlic | yes | yes |
| `supplies` | parchment paper, foil, disposable skewers | yes | yes |
| `household` | paper towels, toothpaste, TP | no | yes |

---

## Data Model

```
shop                        ← one active shop per chef; singleton for now
  shop_recipe               ← recipes the chef has added to this shop trip
  shop_item                 ← one row per recipe_item (provenance FK); item_id denormalized for grouping
  shop_item_status          ← keyed by (shop_id, item_id); no row = active, 'purchased', 'deferred'
```

### shop

One active shop per chef (`is_active = TRUE`). Auto-created on first `addRecipe` call.

### shop_recipe

Tracks which recipes are on this shop. Used for:
- Display ("sourced from Bolognese")
- Cleanup when a recipe is removed

### shop_item

One row per `recipe_item` that has been added to the shop. The key insight: provenance is a FK to `recipe_item`, not a denormalized copy. This means:
- No staleness when recipe ingredients change — `UPDATE shop_item SET item_id = X WHERE recipe_item_id = Y`
- Clean removal — `DELETE FROM shop_item WHERE recipe_item_id IN (...)`
- Multiple recipes contributing the same item each get their own row (same `item_id`, different `recipe_item_id`)

```sql
shop_item (
  id,
  shop_id          FK NOT NULL,
  item_id          FK NOT NULL,    -- denormalized for grouping/display; kept in sync with recipe_item
  recipe_item_id   FK,             -- sourced from a recipe ingredient
  pantry_item_id   FK,             -- sourced from pantry low/out (future)
  created_at
)
```

Exactly one of `recipe_item_id` / `pantry_item_id` is non-null.

### shop_item_status

Separate from `shop_item` so that status survives item deduplication and is keyed by the logical display unit (item), not the provenance unit (recipe_item).

```sql
shop_item_status (
  shop_id    FK NOT NULL,
  item_id    FK NOT NULL,
  status     TEXT NOT NULL CHECK (status IN ('purchased', 'deferred')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (shop_id, item_id)
)
```

---

## Shop Page — `/shop`

The shop page (`app/app/app/(shell)/shop/page.tsx`) merges two sources into a single unified list:

1. **Pantry staples** (low/out) — shown even if not formally on the shop list; battery icon indicates level
2. **Shop items** — recipe-sourced items from `grocery.list` tRPC query

Items are grouped by catalog category and sorted using `KIND_ORDER` from `@gourmise/ui`. Checked items collapse to save space. The chef can tap the star icon to add/remove a shop item from their pantry staples.

---

## Key Behaviors

| Event | Effect |
|---|---|
| Recipe added to shop | INSERT `shop_recipe`; INSERT `shop_item` for each `recipe_item` (ON CONFLICT DO NOTHING) |
| Recipe removed from shop | DELETE `shop_recipe`; DELETE `shop_item` WHERE `recipe_item_id` IN recipe's items; clean up orphaned `shop_item_status` |
| Recipe deleted (soft-delete) | Same cleanup as "removed from shop" — `recipe.delete` removes `shop_recipe`, `shop_item`, and orphaned `shop_item_status` for the chef's active shop |
| Recipe ingredient added (recipe is on shop) | INSERT `shop_item` for all active shops containing that recipe |
| Recipe ingredient updated | UPDATE `shop_item SET item_id = X WHERE recipe_item_id = Y` |
| Recipe ingredient deleted | DELETE `shop_item WHERE recipe_item_id = X`; clean up orphaned `shop_item_status` |
| Item checked off | INSERT `shop_item_status` with status='purchased' (or DELETE if already purchased — toggle) |
| Item unchecked | DELETE `shop_item_status` |

---

## API (`groceryRouter`)

tRPC procedures under `grocery.*` (rename to `shop.*` is a planned follow-up):

| Procedure | Type | Description |
|---|---|---|
| `grocery.list` | query | Returns all shop items with recipe contributions and pantry staple info |
| `grocery.toggleItem` | mutation | Toggle purchased status via `shop_item_status` |
| `grocery.addRecipe` | mutation | Add a recipe to the active shop |
| `grocery.removeRecipe` | mutation | Remove a recipe and its items from the shop |
| `grocery.listRecipeUids` | query | UIDs of recipes currently on the shop (used to show add/remove button) |

---

## What's Not Built Yet

| Feature | Notes |
|---|---|
| Pantry-sourced shop_item rows | Low/out staples appear on shop page via client-side merge, not `shop_item` rows with `pantry_item_id` |
| Collections | `collection`/`collection_item`/`collection_recipe` tables are in the target model but not yet built |
| "Done shopping" / archive | No archive flow yet; clearing is done by removing recipes one by one |
| Purchase count on pantry_item | Planned: increment `purchase_count` on check-off for sorting by popularity |
| Shop router rename | `groceryRouter` and `grocery.*` procedure names are pending a rename to `shopRouter` / `shop.*` |
