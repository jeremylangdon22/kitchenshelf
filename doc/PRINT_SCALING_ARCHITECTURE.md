# Gourmise — Print View & Recipe Scaling Architecture

> **Deferred** — print view routes are not yet built. This document describes the intended design.

---

## Print View

### URL

```
/recipe/[slug]-[external_uid]/print              ← default servings
/recipe/[slug]-[external_uid]/print?servings=8   ← scaled to 8 servings
```

A dedicated Next.js page, purpose-built for print. Chef uses browser native print (`Cmd+P` / `Ctrl+P`) or a "Print" button on the page that triggers `window.print()`.

### What's Included

| Content | Included |
|---|---|
| Title | ✓ |
| Chef name (attribution) | ✓ |
| Servings (scaled if applicable) | ✓ |
| Diet categories | ✓ |
| Description / intro notes | ✓ |
| Ingredients (grouped, scaled, friendly fractions) | ✓ |
| Steps (grouped) | ✓ |
| Recipe notes | ✓ |
| Primary photo | ✓ |
| Cook log | ✗ |
| Navigation / chrome | ✗ |
| Edit / share controls | ✗ |
| Non-diet categories / facet tags | ✗ |
| Additional photos (gallery) | ✗ |

### Diet Categories in Print

Displayed as a simple tag line under the title:

```
My Classic Bolognese
Serves 4  ·  Gluten-Free  ·  Dairy-Free
```

Only Diet category group is shown — Cuisine, Meal Type, Seasons, Equipment are for discovery, not the kitchen.

---

## Recipe Scaling

### Entry Point

Chef enters desired servings — multiplier is computed from `recipe.serving_count`:

```
multiplier = desired_servings / recipe.serving_count
```

More intuitive than a raw multiplier ("make this for 8 people" vs "triple it"). Accessible from the recipe detail page and the print URL via `?servings=`.

### Quantity Scaling

`quantity` is stored as `DECIMAL` in the DB. Scaling is `quantity * multiplier`. Display layer renders decimals as friendly fractions:

- `1.5` → `1½`
- `0.25` → `¼`
- `0.75` → `¾`

### Unit Normalization

When scaling causes a quantity to cross a threshold, it converts to a more natural unit:

- `3 tsp → 1 Tbsp`
- `4 cups → 1 quart`
- `16 oz → 1 lb`

Informal units with accepted culinary equivalents participate in normalization:
- `1 pinch ≈ 1/16 tsp`
- `1 dash ≈ 1/8 tsp`

### Data Model

```
unit
  id
  name              ← "tsp", "Tbsp", "cup", "handful", "clove", "pinch"...
  is_convertible    ← true for tsp/Tbsp/cup/oz/lb/pinch/dash; false for handful/clove/sprig/whole
  created_at
  updated_at

unit_conversion
  id
  from_unit_id → unit.id
  to_unit_id   → unit.id
  multiplier            ← how many from_units make one to_unit
  threshold             ← minimum quantity in from_units that triggers conversion
  created_at
  updated_at
```

`ingredient.unit` is a FK to `unit.id` — not free text. Ensures consistency across the platform.

### Non-Convertible Units

Units where `is_convertible = false` (handful, clove, sprig, whole, egg, slice) scale the quantity number only — unit stays the same:

- `2 handfuls × 2 = 4 handfuls` ✓
- `1 egg × 0.5 = 0.5 egg` → flagged to chef

### Edge Cases

When scaling produces a non-integer quantity for a count-based unit (egg, clove, slice):
- Display as approximate: `~2 eggs`
- Visual indicator that this was rounded — chef adjusts to taste

Scaling logic lives **server-side** — business logic stays in the API.
