# Recipes — Product Requirements

## Structure

Each recipe has standard structured fields:
- Title
- Description / intro notes
- Servings
- Ingredients (grouped sections, each containing: quantity, unit, food item, optional `variant_text` holding the full original ingredient expression (e.g. "chopped fresh parsley", "lemon juice, for finishing") with canonical item name casing overlaid, optional modifier, optional note)
- Steps (grouped sections, ordered list within each section)
- General notes
- Categories (see `PRD_catalog.md`)
- **Photos** (multiple, stored in Cloudinary; one designated as primary — shown on the recipe detail page; photos can be removed directly from the recipe page in edit mode, or via the references workflow)
- **Source link**: when a recipe was imported from a reference, a link back to the original page (↗ title) is shown below the recipe title; stored in `recipe_reference` join table; populated at import time
- **Status**: Draft or Published
  - Draft recipes are private regardless of sharing settings
  - Published is required before a recipe can be shared to the global collection or specific users
  - Status is a facet in personal box search

---

## Creating a Recipe

Recipes are created by **importing** — not by manually entering from scratch in-app.

Import sources:
- Google Doc URL (fetched and parsed)
- Web URL (scraped and parsed)
- File upload: PDF, image, or other document (including handwritten recipe card photos)

On import, AI (Snowflake Cortex) **auto-parses** the content into structured recipe fields, including ingredient groups, step groups, and a primary photo extracted from the source page where available. Handwritten recipe cards are handled via OCR.

User reviews and confirms the parsed result before saving — photos can be kept or discarded.

---

## Editing a Recipe

- Full in-app editor for all structured fields after creation
- Recipes evolve over time via in-app edits

---

## Deleting a Recipe

- A recipe can be deleted from your collection at any time
- Deletion **automatically revokes** all shares (global collection and direct shares)
- Imported copies in other users' collections are **not affected** — they keep their copy
- If other users had the deleted recipe as a reference, the reference is marked **[Deleted] — Chef Name** but the snapshot content is preserved and remains accessible

### Soft-delete mechanics

Recipe deletion is a soft delete (`is_deleted = TRUE`, `deleted_at` set). The `recipe_item` rows are **left intact** — ingredient text, quantities, and positions are preserved. Only `recipe_item.item_id` (the food-item link) may be nulled out later if the linked food item is itself deleted (see below).

This means a deleted recipe can be fully resurrected: all ingredient rows still exist, and each one can be re-linked to a food item via the normal ingredient editing flow.

### Food item deletion and soft-deleted recipes

When a chef deletes a custom food item:

1. If the item is referenced by any **active** (non-deleted) recipe, deletion is blocked and those recipes are shown to the chef.
2. If the item is referenced only by **soft-deleted** recipes, `recipe_item.item_id` is set to `NULL` on those rows — the ingredient row is preserved (name, quantity, etc.) but the food-item link is cleared. This keeps the soft-deleted recipe self-consistent and re-parseable if ever resurrected.
3. Any references in `pantry_item` and `shop_item` are deleted (pantry staple tracking and shopping list entries for that item are removed).

---

## Cook Log

Each recipe has a cook log — a list of cooking sessions, fully editable:
- Date cooked
- What I learned
- Tweaks to try next time
- Entries can be edited or deleted
- **Always private** — never exposed when a recipe is shared or published to the global collection

---

## Recipe Scaling

- Chef enters desired servings — multiplier is computed from `recipe.serving_count`
- Ingredient quantities are scaled and displayed as friendly fractions (e.g. `1½`, `¼`)
- Units normalize automatically when scaling crosses thresholds (e.g. 3 tsp → 1 Tbsp, 4 cups → 1 quart)
- Count-based units that produce non-integer results (e.g. 1.5 eggs) are flagged as approximate — chef adjusts to taste
- Scaling available on recipe detail and print view
