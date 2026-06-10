---
name: Food item catalog — item_part and variant design
description: Design decisions for item_part table and variant_text column on recipe_ingredient
type: project
---

Decisions from 2026-05-06 design session, updated 2026-05-10.

**No item_alias table** — dropped in V63. Synonyms and abbreviations (EVOO, Garbanzo Beans, Scallions) are first-class `item` rows with direct name matching. No `is_preferred` flag.

**item_part** ✓ done — part-of-whole expressions: lemon zest → Lemons, egg yolk → Eggs, garlic clove → Garlic, etc. Has `ingredient_singular_name` for countable parts (e.g. "Egg Yolk" singular for "Egg Yolks" plural); NULL for uncountable (lemon zest). Seeded via `R__seed_item_parts.sql` (fully managed, deletes before reinserting). Parser maps both `name` and `ingredient_singular_name` to the same part, so singular/plural both resolve without duplicate rows.

**Parser part resolution** ✓ done — `parseIngredientLine` accepts `ItemPart[]`. Part lookup (singular + plural) runs before item name matching. Parts always set `variantText` via `formatVariantText` (never null — a part is never the preferred display name). Hyphens are normalized to spaces at match time (`deHyphen`), so "Flat-Leaf Parsley" → "Flat Leaf Parsley".

**variant_text column on recipe_ingredient** ✓ done — holds the FULL original ingredient expression verbatim (e.g. "chopped fresh parsley", "lemon juice, for finishing"). Display overlays the canonical item name's casing onto the matching substring. `preparation` column dropped (V53). `modifier` stays. Shop page shows `…` after quantity when variant_text is set; tapping expands the button in-place to show the full expression.

**No item_variant table** — variant_text is a column on `recipe_ingredient`, not a join to a separate table.

**Different item vs. variant criterion** — Fresh Basil and Dried Basil are separate items; so are EVOO and Olive Oil. Rule: if not interchangeable in a recipe without changing the dish, it's a separate item, not a variant.

**Catchall item "Other"** — seeded system item (catalog: Other > Other). Import parser assigns all unresolved ingredients to this item rather than producing `kind: 'text'`. `kind: 'text'` is no longer produced by the import pipeline.

**ingredient_plural_name dropped** — removed in V64. Pluralization in display uses the item.name directly (already plural for countable nouns per naming convention). `ingredient_singular_name` remains for singular display of countable items ("1 Egg Yolk" vs "2 Egg Yolks").

**Why:** Avoid text ingredients on import, enable pantry matching for parts, simplify recipe_ingredient schema long-term.
**How to apply:** Don't add a type field to item_part or create an item_variant table — both were ruled out. Don't aggregate shopping list quantities across units. The only resolution tables are `item` (direct matching) and `item_part` (parts lookup).
