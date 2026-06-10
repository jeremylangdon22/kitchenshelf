# Catalog — Product Requirements

## Categories & Category Groups

- Category groups and categories are **platform-wide** — shared across all chefs
- Any chef can create a new category group or category if it doesn't already exist
- Case-insensitive uniqueness enforced within a group
- A recipe can have multiple categories across multiple groups
- `created_by` tracked for audit purposes only — categories are not owned by any individual chef

### Category Groups

| Group | Assignment | Examples |
|---|---|---|
| Cuisine | AI suggests, chef confirms | Italian, Japanese, Mexican, French, Thai... |
| Meal Type | AI suggests, chef confirms | Breakfast, Lunch, Dinner, Appetizer, Dessert, Snack, Side... |
| Seasons | AI suggests, chef confirms | Spring, Summer, Fall, Winter |
| Diet | AI suggests, chef confirms | Vegan, Vegetarian, Gluten-Free, Paleo, Dairy-Free, Nut-Free... |
| Equipment | AI suggests, chef confirms | Cast Iron, Instant Pot, Wok, Stand Mixer, Grill... |
| Occasion | Chef only | Weeknight, Holiday, Date Night, Meal Prep... |

AI suggestions are presented during import and merge review — chef can accept, adjust, or remove before saving.

---

## Food Item Catalog

Ingredient-based filtering powered by the `item` catalog (a hierarchical tree via `catalog`). See `FACETS_ARCHITECTURE.md` for full taxonomy.

| Group | Tiers | Examples |
|---|---|---|
| Protein | 3 | Meat → Chicken → Thigh |
| Produce | 3 | Vegetables → Alliums → Garlic |
| Dairy | 2 | Cheese, Cream, Butter... |
| Plant-Based Milks | 1 | Almond Milk, Oat Milk... |
| Dry Goods | 3 | Grains & Starches → Rice... |
| Spices & Herbs | 2 | Spices, Herbs |
| Oils & Fats | 2 | Oils, Animal Fats |
| Condiments & Sauces | 2 | Stock, Fermented, Preserved |

Cortex assigns `recipe_item.item_id` at parse time. Facet panel supports tree-checkbox selection — checking a parent selects all descendants. New catalog items are created automatically when Cortex encounters unmapped ingredients.

### Catalog Item Lifecycle

New items created by Cortex start as chef-private (`chef_id` set). Admin can:

- **Promote** — set `chef_id = null` → platform-wide
- **Edit then promote** — rename or reclassify, then promote
- **Merge** — duplicate of existing entry; point references to canonical, delete this one
- **Keep chef-private** — leave `chef_id` set; item remains visible only to that chef

### Item Parts

Synonyms and abbreviations (EVOO, Garbanzo Beans, Scallions, etc.) are promoted to first-class `item` rows — there is no separate alias table. The parser resolves them via direct item name matching (with hyphen normalization).

**`item_part`** — part-of-whole expressions where the recipe specifies a component, not the whole item:
- egg yolk → Eggs, lemon zest → Lemons, garlic clove → Garlic
- A part is never the preferred display name for its parent item

`item_part` serves two purposes: **parsing** (resolving ingredient text to the correct catalog item) and **display** (bolding the matched part name phrase in the ingredient list, not just the item name). For example, "Fresh Parsley" as a part bolds the whole phrase rather than just "Parsley".

`item_part` is system-managed and seeded via `R__seed_item_parts.sql`. The parser checks parts before direct item name matching, using two strategies:
1. **Exact match** — the parsed ingredient name matches a part name exactly (case-insensitive)
2. **Word-set fallback** — all words of a multi-word part appear (with plural tolerance) anywhere in the parsed name; handles size/prep prefixes like "large garlic cloves" → "Garlic Cloves" → Garlic

Hyphens in ingredient text are normalized to spaces at match time, so "Flat-Leaf Parsley" resolves to "Flat Leaf Parsley". Only add parts that the parser cannot resolve on its own (via direct item matching), or where bolding a multi-word phrase improves display — "Fresh Basil" is worth a part so the display reads "**Fresh Basil**" not "Fresh **Basil**".
