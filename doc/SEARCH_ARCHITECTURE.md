# Gourmise — Search Architecture

## Overview

All search is implemented using Postgres full-text search (tsvector/GIN indexes). No external search service.

---

## 1. Recipe Search

### Keyword Search

A denormalized `search_vector tsvector` column on `recipe` aggregates all searchable text with weighted relevance:

| Weight | Fields |
|---|---|
| `A` | `recipe.title` |
| `B` | `ingredient.name` |
| `C` | `recipe.description`, `step.instructions` |
| `D` | `recipe_note.content`, `ingredient.note` |

```sql
ALTER TABLE recipe ADD COLUMN search_vector tsvector;
CREATE INDEX recipe_search_idx ON recipe USING GIN(search_vector);
```

`search_vector` is maintained by a DB trigger that fires on mutations to `recipe`, `ingredient`, `step`, and `recipe_note`. `ts_rank` provides relevance ordering.

**Field targeting** (title / ingredients / notes / all) maps to tsvector weights — e.g. "title only" queries weight A, "ingredients" queries weights A+B, "all" queries A+B+C+D.

Keyword is optional — omitting it returns all recipes matching the active facet filters.

### Facets

| Facet | Mechanism |
|---|---|
| Scope (mine / shared with me) | `WHERE` clause union across `recipe.chef_id`, `recipe_share` |
| Category group filters | JOIN on `recipe_category` / `category`; AND between groups, OR within a group |
| Status (draft / published) | `WHERE recipe.status` — my collection only |
| Field targeting | Affects which tsvector weights are queried (see above) |

**Facet counts** (e.g. "Italian (12)") are returned in the same query via conditional aggregation — no separate round trips.

### Ingredient Facets

See `FACETS_ARCHITECTURE.md` for the full catalog taxonomy and data model. Ingredient facets use the `item` catalog — a hierarchy assigned at parse time by Cortex via `recipe_item.item_id`. Queried via `WITH RECURSIVE` on `catalog.parent_id`.

### tRPC Procedure (sketch)

```typescript
recipe.search({
  keyword?: string,
  scope: ('mine' | 'shared')[],
  categories: Record<categoryGroupId, categoryId[]>,
  status?: ('draft' | 'published')[],
  fields: 'title' | 'ingredients' | 'notes' | 'all',
  page: number,
  pageSize: number,
})
```

Results include: `recipe.id`, `recipe.title`, `recipe.status`, primary photo, categories, chef info (global collection only).

---

## 2. References Search

Simple keyword search — no facets, no relevance weighting.

A `content TEXT` column is added to `reference`, populated at scrape time with the parsed text content (Playwright + turndown markdown output). A single `search_vector tsvector` covers all searchable fields.

```sql
ALTER TABLE reference ADD COLUMN content TEXT;
ALTER TABLE reference ADD COLUMN search_vector tsvector;
CREATE INDEX reference_search_idx ON reference USING GIN(search_vector);
```

`search_vector` is built from `title`, `url`, and `content`. Maintained by DB trigger on `reference` mutations.

Searches across: title, URL, ingredients, and steps (all captured in `content`).

---

## 3. Post Search

Posts are not keyword-searchable. Feed browsing is chronological — chefs see posts from chefs they follow, ordered by `post.posted_at` descending. Post photos are not indexed or searchable.

---

## 4. Chef Search

No FTS needed.

- Search by handle or display name: `ILIKE` on `chef.handle` and `chef.display_name`
- Lookup by email: exact match on `chef.email`

Used primarily in the direct recipe sharing flow.

---

## Data Model Changes

| Table | Change |
|---|---|
| `recipe` | Add `search_vector tsvector` + GIN index + maintenance trigger |
| `reference` | Add `content TEXT`, `search_vector tsvector` + GIN index + maintenance trigger |
| `catalog` | Hierarchy table (replaces `facet_group`, `facet`, `ingredient_facet` and the old self-referencing `food_item`) |
| `item` | Leaf-level catalog entries; `catalog_id` FK places each item in the hierarchy |
| `recipe_item.item_id` | FK — maps a recipe ingredient to the catalog |
