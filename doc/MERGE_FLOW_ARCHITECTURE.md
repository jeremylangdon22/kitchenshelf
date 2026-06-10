# Gourmise — Merge & Import Review Architecture

> **Deferred** — the merge flow is not yet built. This document describes the intended design.

## Overview

The import review and merge flows share a common review UI. Both present a split-screen where the chef reconciles parsed/source content against their recipe on the left, with the original source material on the right.

---

## Source Types

| Source Type | Scrape | Parse | Right Panel |
|---|---|---|---|
| URL | Playwright + turndown (sync) | Cortex | Screenshot (stored as asset) |
| PDF / document upload | — | Cortex | Original file |
| Image / photo upload | — | Cortex (OCR) | Original photo |
| Feed post recipe | — | Already structured | Recipe detail view |
| Existing saved reference | — | Already parsed | Screenshot or original file |

Playwright is called with screenshot enabled for all URL scrapes. Screenshot stored as `reference.screenshot_asset_id → asset.id`.

---

## Data Model Changes

```
reference
  ...existing fields...
  screenshot_asset_id → asset.id    ← new: screenshot of original page (URL sources only)

ingredient
  ...existing fields...
  preparation   TEXT                ← new: "minced", "diced", "julienned", "room temperature"
```

---

## Color System

Three states, consistent across both import and merge flows:

| Color | Meaning |
|---|---|
| **Black** | Confirmed — already in the recipe |
| **Red** | Pending — awaiting chef decision (checkbox to accept, trash to reject) |
| **Green** | Accepted this session — will be saved on confirm, editable inline |

On final confirm, all green becomes black.

---

## Review Screen Layout

### Import Flow (new recipe)

No existing content — everything starts red:

```
[Pending ingredient]    ← red, checkbox + trash
[Pending ingredient]    ← red, checkbox + trash
```

Accept → green. Confirm → green becomes black (saved to recipe).

### Merge Flow (augmenting existing recipe)

Existing recipe content is black. Incoming content layered on top:

```
[Existing ingredient]           ← black, editable inline
[Conflict: same ingredient,     ← red, existing vs incoming values shown side by side
 differing values]
[New incoming ingredient]       ← red, checkbox + trash
[Accepted incoming ingredient]  ← green, editable inline
```

Resolving a conflict: keeping original stays black; accepting incoming value turns green.

A second merge on the same recipe starts fresh — everything previously confirmed is black, new incoming starts red.

### Left Panel

```
[ingredients as above]

──────────────────────────────────
Categories
  Cuisine:    [Italian ×]
  Diet:       [Gluten-Free ×]
  Meal Type:  [Dinner ×]
  Seasons:    [Fall ×]
  Equipment:  [Cast Iron ×]
  ...
```

Same color system applies to steps.

**Category panel behavior:**
- Updates in real time as ingredients/steps are accepted or rejected
- Client-side heuristic drives real-time feedback during review
- Authoritative Cortex pass runs on final confirm
- Chef can add, remove, or adjust any category before saving

### Right Panel

The original source material rendered alongside — chef can scan left-right to verify nothing was missed or mis-parsed.

| Source Type | Right Panel Content |
|---|---|
| URL | Screenshot image |
| PDF | PDF viewer |
| Image / photo | Original photo |
| Feed post recipe | Recipe detail view |

---

## Diff Mechanics (Merge Flow)

Cortex performs semantic matching on `ingredient.name`, then field-level comparison:

| Result | Definition | UI Treatment |
|---|---|---|
| **New** | In source, not in recipe | Red, checkbox + trash |
| **Conflict** | Same ingredient, differing field values | Each conflicting field surfaced separately |
| **Same** | Effectively identical | Not shown |

Conflicts are surfaced per field — `quantity`, `unit`, `preparation`, `note` each flagged independently. Chef can pick the source value, keep their original, or edit to a third value.

Same diff logic applies to steps.

---

## Processing (Sync vs. Async)

The merge diff is computed **synchronously** in the API Lambda — result returned directly to the client. No job queue.

If the source is a new URL, scraping happens inline in the same request. Playwright is fast enough that a loading spinner is acceptable.

Import jobs (URL/file → new recipe) remain async as before — user can navigate away while parsing runs.

---

## On Confirm

When the chef confirms the review screen:

1. Accepted ingredients and steps written to recipe
2. Incoming ingredients get `preparation`, `note`, and `food_item_id` assigned by Cortex
3. Reference auto-saved to chef's reference library (if not already saved)
4. Cortex runs authoritative re-evaluation of AI-assigned categories (Diet, Cuisine, Meal Type, Seasons, Equipment) for the full recipe
5. Chef-confirmed category selections from the review screen are saved to `recipe_category`

---

## Grouping of Accepted Items

Accepted ingredients and steps land in groups named after the source's groups, appended to the recipe's existing groups. Chef can rename or reorganize groups after saving.

---

## Handwritten Recipe Cards

A photo of a handwritten recipe card is treated as an image upload:

- Right panel: the original photo
- Cortex OCR extracts and parses ingredients and steps
- Chef scans left-right between photo and parsed result to verify accuracy
- Any OCR errors surface immediately during review
- No model changes needed — handled by existing `import_job.input_type = 'file'` path

---

## Cortex Failure Handling

If the Cortex diff call fails or times out during the merge flow:

- The review screen shows an error message with a **Retry** button
- Retry re-triggers the same diff call with the same inputs
- No partial state is saved — the chef returns to the source selection step if retry is not possible
- Import jobs (async) use `import_job.status = 'failed'` + `error_message` for failure tracking
