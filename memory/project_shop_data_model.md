---
name: Shop data model
description: Agreed target schema for the shopping list feature — replaces the grocery_* tables
type: project
---

# Shop data model

The target schema, agreed 2026-04-30. This replaces the current `grocery_*` tables and fixes structural problems with the original materialized grocery_item approach.

**Why:** `grocery_item` was a fragile materialization — recipe edits caused staleness, remove-recipe cleanup was complex, manual adds were awkward with no quantity and conflicted with recipe-sourced items.

**How to apply:** All new grocery/shop feature work should be designed against this model. Migration is sequenced separately (see below).

---

## Core entities

| Entity | Notes |
|---|---|
| `item` | Catalog entity — the thing itself (garlic, eggs, paper towels) |
| `pantry` | A chef's pantry |
| `recipe` | Cooking instructions |
| `collection` | A reusable named bundle of items and/or recipes (e.g. "Weekly staples", "Christmas extras") |
| `shop` | A shopping list (replaces `grocery`) |

---

## Target schema

```
item

pantry          → pantry_item       (pantry × item + is_staple, low_level)

recipe          → recipe_item       (recipe × item + qty/unit/modifier/prep/note/position/kind)

collection      → collection_item   (collection × item + qty/unit/note/position)
                  collection_recipe (collection × recipe)

shop            → shop_recipe       (shop × recipe)
                  shop_collection   (shop × collection)
                  shop_pantry       (shop × pantry)
                  shop_item         (shop × item — see below)
                  shop_item_status  (shop × item, status: purchased | deferred)
```

### shop_item

One row per (shop, source contribution). An item can have multiple rows if sourced from multiple places (e.g. eggs from Recipe A + eggs from Recipe B + eggs low in pantry = 3 rows, one displayed line).

```sql
shop_item (
  id,
  shop_id             FK NOT NULL,
  item_id             FK NOT NULL,   -- denormalized for grouping/display
  recipe_item_id      FK,            -- if sourced from a recipe (direct or via collection)
  collection_item_id  FK,            -- if sourced from a collection's own items
  pantry_item_id      FK,            -- if sourced from pantry low/out
  -- exactly one of the above three is non-null
)
```

Provenance for collection-sourced recipes: traceable via `shop_collection → collection_recipe → recipe_item`. The `recipe_item_id` is set; `collection_item_id` is null (collection_item is only for a collection's direct items, not its recipes).

### shop_item_status

```sql
shop_item_status (
  shop_id   FK NOT NULL,
  item_id   FK NOT NULL,
  status    TEXT NOT NULL,  -- 'purchased' | 'deferred'
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (shop_id, item_id)
)
```

No row = active (default). `deferred` = pulled off this trip but not done. `purchased` = bought.

Deferral applies to pantry and manual (collection) items in the UI; recipe items do not get the defer option (you committed to making that recipe).

---

## Key behaviors

| Event | Effect on shop_item |
|---|---|
| Recipe added to shop | INSERT shop_item for each recipe_item not already present (by item_id + recipe_item_id) |
| Recipe removed from shop | DELETE shop_item WHERE recipe_item_id IN (recipe's items) AND no other source still needs it |
| Recipe item added (recipe is on shop) | INSERT shop_item if not present |
| Recipe item removed (recipe is on shop) | DELETE shop_item if no other source needs it |
| Collection added to shop | INSERT shop_item for each collection_item + each recipe_item from collection_recipe |
| Collection removed | DELETE shop_item rows sourced from that collection |
| Pantry item goes low/out | INSERT shop_item for all active shops linked to that pantry |
| Pantry item goes stocked | DELETE shop_item WHERE pantry_item_id = X (for active shops) |
| Item purchased (end of shop) | Prompt: "update pantry supply levels?" — resets pantry_item.low_level to stocked if confirmed |
| Shop archived | Deferred items can carry forward to the new shop |

---

## Naming rationale

- `shop` not `grocery` — general enough for any shopping context, not just food
- `shop_item` follows the `pantry_item` / `recipe_item` / `collection_item` pattern — it IS the intersection of shop × item; the provenance columns just explain how it got there
- `shop_item_status` — status of a shop_item (the shop × item relationship)
- `collection` not `manual_list` — reusable, can be attached to shops OR menus; can contain items AND recipes
- `collection_item` / `collection_recipe` — parallel to `recipe_item`

---

## Future extensions

- **Menus:** `menu_recipe (menu × recipe)` + `menu_collection (menu × collection)` → `shop_menu (shop × menu)` as a fourth shop source
- **Collections containing collections:** possible but deferred
- **Serving count scaling:** `shop_recipe.serving_count` multiplier on recipe_item quantities
