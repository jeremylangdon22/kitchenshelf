---
name: Catalog move-item flow
description: How a chef moves a chef-owned item to a different category/subcategory
type: reference
---

# Catalog move-item flow

Chef-owned items can be moved to a different location in the catalog tree via the edit form. The move updates `catalog_id` (and derives `kind` from the new catalog entry) on the item row.

## Flow

1. Chef clicks Edit on a chef-owned item (Edit button only appears for `is_chef_owned = true`)
2. Edit form opens: name, `+ ingredient names` link, Save/Cancel/Move to…/Delete
3. Chef clicks `Move to…` — Category and Subcategory dropdowns appear inline above the action buttons
4. Chef selects a Category; Subcategory dropdown enables and populates
5. Chef selects a Subcategory, then clicks Save
6. `chef.updateItem` fires with `{ id, name, catalogId: subcategoryId }`
7. API looks up the catalog entry's `kind`, updates `catalog_id` and `kind` together
8. On success: edit state clears, move state clears, list invalidates

## Key details

- **`Move to…` label is constant** — button text doesn't change to "Cancel move"; it darkens when pickers are open
- **Kind update**: moving an item updates its `kind` to match the catalog entry's `kind` (food/supply/household) — keeps kind-filter behaviour correct
- **Admin pages**: `categories: []` is passed as a no-op stub; `ItemRow` only shows `Move to…` when `categories.length > 0`
- **BigInt coercion**: both `id` and `catalogId` use `z.coerce.number()` in `updateItem`
- **Platform items**: `Move to…` only shown when `item.is_chef_owned = true`

## Key files

| File | Role |
|------|------|
| `lib/ui/src/food-item-tree.tsx` | `ItemRow` — move pickers, `SharedProps.categories/movingId/moveCategory/moveSubcategory` |
| `app/app/app/(shell)/catalog/page.tsx` | `movingId/moveCategory/moveSubcategory` state, wired into `onEditSave` |
| `app/api/src/routers/chef.ts` | `updateItem` — optional `catalogId`, fetches catalog kind, updates both fields |
