# Merging — Product Requirements

A key workflow: using a source recipe to augment an existing recipe.

---

## Flow

1. User selects an existing recipe from their collection
2. User provides a source recipe URL (or selects an existing saved reference)
3. App scrapes/parses the source recipe synchronously
4. App presents a **split-screen diff view**:
   - **Left panel**: existing recipe content + incoming source content (color-coded)
   - **Right panel**: original source material (screenshot for URLs, original file for uploads)
5. User reviews and edits:
   - Existing recipe ingredients/steps — editable inline
   - Accepted incoming ingredients/steps — shown in green, editable before confirming
   - Pending incoming items — shown in red, with checkbox (accept) and trash (reject)
   - Conflicts (same ingredient, differing field values) — each field surfaced separately; chef picks source version, keeps original, or edits to a third value
6. Categories panel updates in real time as ingredients/steps are accepted or rejected
7. User confirms — selected items added to recipe, categories saved, reference auto-saved to reference library

---

## Scope

- Applies to both ingredients and steps (including their sections/groupings)
- Sources can be external URLs, file uploads, or recipes from the global collection
- User has full control — nothing is added without explicit selection
- **Conflict handling** — conflicts surfaced per field (quantity, unit, preparation, note) independently
- **Grouping** — accepted items land in groups named after the source's groups, appended to existing recipe groups
