# Shop — Product Requirements

The shop is a shopping list built from the chef's recipe collection, pantry staples, and manual additions via collections. One active shop per chef at a time.

See `GROCERY_LIST_ARCHITECTURE.md` for detailed data model and key behaviors.

---

## What's Built

### Shop (`/shop`)

- One active shop per chef (`is_active = true`)
- Chef adds recipes to the shop; ingredients appear automatically on the list
- Items grouped by catalog category and `item.kind`
- Chef checks off items as they shop — checked items collapse to save space
- Chef can tap the star icon on any item to add/remove it from their pantry staples

### Recipes on the Shop

- Add / remove a recipe from the shop via the recipe detail page (API: `grocery.addRecipe` / `grocery.removeRecipe`)
- UI toggle on recipe pages: **Add to Shop** / **Remove from Shop** — not yet built in the app UI
- Each `recipe_item` gets a `shop_item` row (provenance FK, not a copy — stays in sync with recipe edits)
- Multiple recipes contributing the same item each get their own `shop_item` row, displayed as one line

### Item Status

- `shop_item_status` keyed by `(shop_id, item_id)` — separate from provenance rows so status is per display-item, not per source
- No row = active. Statuses: `purchased`, `deferred`
- Deferral applies to pantry and collection-sourced items; recipe items don't get the defer option

---

## What's Not Built Yet

| Feature | Notes |
|---|---|
| Add to Shop / Remove from Shop toggle | API exists (`grocery.addRecipe` / `grocery.removeRecipe`); UI toggle on recipe pages not yet wired up |
| Collections | Reusable named bundles of items and/or recipes (e.g. "Weekly staples", "Costco run"); schema: `collection`, `collection_item`, `collection_recipe`, `shop_collection`; `shop_item` gets a `collection_item_id` FK as third provenance type |
| Pantry-sourced shop_item rows | Low/out staples currently appear via client-side merge, not `shop_item` rows with `pantry_item_id` |
| "Done shopping" / archive | No archive flow yet; clearing done by removing recipes one by one |
| Purchase count | Increment `pantry_item.purchase_count` on check-off; use later to sort staples by popularity |
| Shop router rename | `groceryRouter` and `grocery.*` procedure names pending rename to `shopRouter` / `shop.*` |

---

## Pantry

A chef's pantry is a named ingredient inventory. Supports multiple pantries (e.g. "Home", "Lake House"). The default pantry is linked to the active shop for staple checks.

- **Staple list view** — mobile-optimized; chef walks the pantry, taps to mark `is_low = true`, adds new staples on the spot
- Low/out staples appear on the shop list
- On item purchase, prompt: "update pantry supply levels?" — resets `pantry_item.low_level` to stocked if confirmed
- When a shop is archived, deferred items can carry forward to the new shop

### Pantry status: partially built

`pantry` and `pantry_item` tables exist. Full pantry management UI and the pantry → shop_item provenance link (`pantry_item_id` on `shop_item`) are deferred.

---

## Collections (Deferred)

A `collection` is a reusable named bundle of items and/or recipes, attachable to a shop.

- Examples: "Weekly staples", "Costco run", "Thanksgiving extras"
- `collection_item` — items with qty/unit/note
- `collection_recipe` — recipes (contributes their ingredients via `recipe_item`)
- `shop_collection` — attaches a collection to a shop
- When a collection is added to a shop, its items and recipes' ingredients appear on the shopping list
- Collections are reusable across shops (unlike shop-specific recipes)
