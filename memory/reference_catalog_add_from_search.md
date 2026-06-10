---
name: Catalog add-from-search flow
description: How a chef adds a new item to the catalog starting from a search query
type: reference
---

# Catalog add-from-search flow

When a chef searches the catalog and doesn't find what they need, a `+ [search term]` link appears below the results. Clicking it opens an inline form that lets the chef pick a location in the category tree and save a new item.

## Flow

1. Chef types a search term (e.g. "ginger") — filtered tree results appear
2. `+ ginger` link appears below results (only when search is active and data is loaded)
3. Clicking it opens `SearchAddForm` with the category picker auto-expanded
4. Name field is pre-filled with the search term, title-cased (e.g. "Ginger")
5. Chef picks Category → Subcategory (cascading; subcategory row appears in amber as a next-step cue)
6. Name input appears at leaf indent level once subcategory is selected
7. Chef edits name if needed, clicks Save
8. `chef.createItem` mutation fires with `{ name, catalogId: subcategoryId }`
9. On success: form resets, `utils.chef.listItems.invalidate()` refreshes the list

## Key details

- **Title case**: applied both when pre-filling the name (on `+ [search]` click) and on submit via `toTitleCase()`
- **Duplicate prevention**: `createItem` checks `LOWER(name) = LOWER(input)` for same parent + same chef before inserting; throws `CONFLICT` with a user-facing message
- **BigInt coercion**: `catalogId` uses `z.coerce.number()` — Postgres returns IDs as strings
- **Cache invalidation**: uses `utils.chef.listItems.invalidate()` (not `refetch()`) — more reliable after mutations
- **Subcategory required**: Save is disabled until a subcategory is selected; categories without subcategories use the category id as parent directly

## Key files

| File | Role |
|------|------|
| `app/app/app/(shell)/catalog/page.tsx` | `SearchAddForm` component + `addFromSearch*` state |
| `app/api/src/routers/chef.ts` | `createItem` procedure — duplicate check + BigInt coerce |
