# Gourmise — Food Catalog & Facets Architecture

## Overview

Two distinct systems for classifying and filtering recipes:

1. **Category-based facets** — recipe-level labels, stored in `category_group` / `category` / `recipe_category`
2. **Food catalog** — a canonical ingredient hierarchy that powers ingredient-based search, grocery list grouping, and chef pantry

> **Note:** The food catalog uses two tables: `catalog` (the hierarchy) and `item` (leaf entries). This replaced an earlier `food_item` self-referencing design, which itself replaced `facet_group`, `facet`, and `ingredient_facet` tables. None of those older tables exist.

---

## Category-Based Facets

Use the existing `category_group` / `category` / `recipe_category` tables. No model changes needed.

| Group | Assignment | Values (examples) |
|---|---|---|
| Cuisine | AI suggests, chef confirms | Italian, Japanese, Mexican, French, Thai, Indian... |
| Meal Type | AI suggests, chef confirms | Breakfast, Lunch, Dinner, Appetizer, Dessert, Snack, Side... |
| Seasons | AI suggests, chef confirms | Spring, Summer, Fall, Winter |
| Diet | AI suggests, chef confirms | Vegan, Vegetarian, Gluten-Free, Paleo, Dairy-Free, Nut-Free... |
| Equipment | AI suggests, chef confirms | Cast Iron, Instant Pot, Wok, Stand Mixer, Grill... |
| Occasion | Chef only | Weeknight, Holiday, Date Night, Meal Prep... |

Cortex infers Cuisine, Meal Type, Seasons, Diet, and Equipment from recipe content at parse time. Suggestions are presented during the import review step — chef can accept, adjust, or remove before saving.

---

## Food Catalog

### Concept

A canonical, platform-wide catalog of every food item a chef might cook with. Organized as a self-referencing hierarchy by food type (not store layout). Maintained and extended by Cortex as new ingredients are encountered.

The catalog serves three purposes:
1. **Ingredient search facets** — "show me recipes with chicken thigh"
2. **Shop list grouping** — items grouped by `item.kind` and catalog category
3. **Chef pantry** — a chef's personal ingredient library maps to catalog items

### Data Model

```
catalog
  id
  parent_id  → catalog.id (nullable)  ← null = top-level group
  name                                ← "Legumes", "Alliums", "Peas", etc.
  kind                                ← 'food' | 'supplies' | 'household'
  created_at

item
  id
  catalog_id → catalog.id             ← places item in the hierarchy
  name                                ← "Fresh Pea", "Canned Chickpea", etc.
  chef_id    → chef.id (nullable)     ← null = platform-wide; non-null = chef-private
  kind                                ← 'food' | 'supplies' | 'household'
  is_seeded
  ingredient_singular_name
  ingredient_plural_name
  created_at
```

`catalog` represents all hierarchy nodes (groups and subgroups). `item` represents leaf entries — specific things a chef actually cooks with or buys. The hierarchy is organized by **what the food is**, not by store layout.

Querying a parent catalog node uses `WITH RECURSIVE` on `catalog.parent_id` to include all descendant items.

### How Ingredients Map to the Catalog

```
recipe_item
  item_id → item.id (nullable)  ← Cortex assigns at parse time
  name                          ← display name as written in recipe
```

`recipe_item.name` is kept as the display name ("fresh garlic", "2 large eggs") — it's what appears in the recipe. `item_id` is the canonical reference used for search and shop list consolidation.

If Cortex cannot map an ingredient to an existing catalog item, it creates a new `item` entry with `chef_id` set to the chef whose recipe triggered it. The catalog grows automatically over time — admin can promote chef-private items to platform-wide by setting `chef_id = null`.

### Visibility Rule

All chef-facing queries against `item` (facet panel, shop list grouping, pantry picker) must filter:

```sql
WHERE item.chef_id IS NULL
   OR item.chef_id = [current_chef_id]
```

Platform-wide approved entries (`chef_id = null`) plus the chef's own private entries. No other chef's private items are ever visible.

### UI Behavior

Facet panel renders the full catalog tree with checkboxes. Checking a parent node selects it and all children. Partial selection shows an indeterminate (dash) state on the parent.

### Ingredient Model Change

`ingredient.note` is split into two fields:

```
ingredient
  ...
  preparation   ← "minced", "diced", "julienned", "room temperature"  (new)
  note          ← "preferably organic", "or substitute X"
```

`preparation` is used in semantic diffing during the merge flow.

### Form / State

Ingredient form (fresh, canned, frozen, dried) **is in the catalog at the leaf level** when the form meaningfully changes what you'd buy at the store — different unit, or different unit conversion.

A chef filtering by a parent catalog node (e.g. "Peas") sees all descendant items via `WITH RECURSIVE`. Filtering by a leaf item (e.g. "Frozen Pea") narrows to that form only.

Forms that don't change the shopping context (e.g. "room temperature butter" vs "cold butter") are not split in the catalog — that detail lives in `ingredient.preparation`.

---

## Food Catalog Taxonomy

Organized by what the food **is**, not where it's found in a store. Store aisle grouping is handled by `item.kind` and catalog category at query time.

```
Alliums
  Onion                 → Produce
  Garlic                → Produce
  Garlic (Jarred)       → Canned & Jarred
  Shallot               → Produce
  Leek                  → Produce

Leafy Greens
  Spinach               → Produce
  Frozen Spinach        → Frozen
  Kale                  → Produce
  Arugula               → Produce

Brassicas
  Broccoli              → Produce
  Frozen Broccoli       → Frozen
  Cauliflower           → Produce
  Cabbage               → Produce

Root Vegetables
  Carrot, Parsnip, Beet, Turnip   → Produce

Nightshades
  Tomato                → Produce
  Canned Tomato         → Canned & Jarred
  Pepper                → Produce
  Eggplant              → Produce

Squash
  Zucchini, Butternut Squash, Acorn Squash   → Produce

Mushrooms
  Cremini               → Produce
  Button                → Produce
  Portobello            → Produce
  Shiitake              → Produce
  Oyster                → Produce
  King Trumpet          → Produce
  Dried Shiitake        → Dry Goods
  Dried Porcini         → Dry Goods

Legumes
  Peas
    Fresh Pea           → Produce
    Frozen Pea          → Frozen
    Canned Pea          → Canned & Jarred
  Chickpea
    Dried Chickpea      → Dry Goods
    Canned Chickpea     → Canned & Jarred
  Black Bean
    Dried Black Bean    → Dry Goods
    Canned Black Bean   → Canned & Jarred
  Navy Bean
    Dried Navy Bean     → Dry Goods
    Canned Navy Bean    → Canned & Jarred
  Lentil                → Dry Goods
  Edamame
    Frozen Edamame      → Frozen
  Green Bean            → Produce

Fruit
  Citrus: Lemon, Lime, Orange, Grapefruit        → Produce
  Stone Fruit: Peach, Plum, Cherry, Apricot      → Produce
  Berries: Strawberry, Blueberry, Raspberry      → Produce
  Tropical: Mango, Pineapple, Banana             → Produce
  Pome: Apple, Pear                              → Produce
  Frozen Fruit: Frozen Mango, Frozen Blueberry   → Frozen

Meat
  Chicken: Thigh, Breast, Wing, Drumstick        → Meat & Seafood
  Beef: Ribeye, Brisket, Collar, Chuck           → Meat & Seafood
  Pork: Shoulder, Butt, Belly, Loin              → Meat & Seafood
  Lamb: Shoulder, Rack, Leg                      → Meat & Seafood
  Turkey: Breast, Thigh                          → Meat & Seafood
  Duck                                           → Meat & Seafood

Fish & Seafood
  Salmon, Cod, Shrimp, Scallop                   → Meat & Seafood
  Tuna
    Fresh Tuna          → Meat & Seafood
    Canned Tuna         → Canned & Jarred
  Anchovy               → Canned & Jarred
  Sardine               → Canned & Jarred

Eggs
  Chicken Egg           → Dairy
  Quail Egg             → Dairy
  Duck Egg              → Dairy

Nuts & Seeds
  Almond, Walnut, Cashew, Sesame, Sunflower      → Dry Goods

Dairy
  Milk, Cream, Butter, Cheese, Yogurt            → Dairy

Plant-Based Milks
  Almond Milk, Oat Milk, Soy Milk, Coconut Milk → Dairy

Grains & Starches
  Rice, Pasta, Flour, Oats, Breadcrumbs          → Dry Goods

Baking
  Sugar, Baking Powder, Chocolate, Vanilla, Yeast → Dry Goods

Sweeteners
  Honey, Maple Syrup, Molasses                   → Dry Goods

Vinegars & Acids
  Apple Cider Vinegar, Balsamic, White Wine Vinegar → Dry Goods

Spices
  Cumin, Coriander, Turmeric, Paprika, Cinnamon  → Dry Goods

Herbs
  Fresh Basil, Fresh Thyme, Fresh Rosemary, Fresh Cilantro → Produce
  Dried Basil, Dried Thyme, Dried Rosemary...    → Dry Goods

Oils & Fats
  Olive Oil, Vegetable Oil, Sesame Oil, Coconut Oil → Dry Goods
  Lard, Ghee, Duck Fat                           → Dry Goods

Bakery
  Croissant             → Bakery
  Bread                 → Bakery
  Baguette              → Bakery
  Roll                  → Bakery
  Pita                  → Bakery
  Bagel                 → Bakery
  Tortilla
    Fresh Tortilla      → Bakery
    Shelf-Stable Tortilla → Dry Goods

Stocks & Broths
  Chicken Stock, Beef Stock, Vegetable Stock     → Canned & Jarred

Condiments & Sauces
  Soy Sauce, Fish Sauce, Miso, Worcestershire    → Dry Goods
  Ketchup, Mustard, Hot Sauce, Mayo              → Dry Goods
```

---

## Data Model Summary

| Table | Role |
|---|---|
| `catalog` | Hierarchy nodes (groups and subgroups) |
| `item` | Leaf catalog entries — specific ingredients/supplies; `catalog_id` places in hierarchy |
| `recipe_item.item_id` | Maps a recipe ingredient to the catalog (nullable) |
| `pantry_item.item_id` | Maps a pantry item to the catalog |
| `shop_item.item_id` | Denormalized from provenance FK for grouping/display |
| `category_group` / `category` / `recipe_category` | Recipe-level labels — unchanged |
