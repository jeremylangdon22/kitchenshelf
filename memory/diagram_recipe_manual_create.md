---
title: Manual Recipe Creation
updated: 2026-05-07
---

# Manual Recipe Creation

A chef builds a recipe from scratch: create a shell, add a title, then add ingredients and steps one at a time. Each edit is an individual mutation — there is no batch save.

```mermaid
sequenceDiagram
    participant Chef as Chef (browser)
    participant App as RecipesPage / RecipePage
    participant API as api (tRPC)
    participant DB as Postgres

    %% ── Create shell ──────────────────────────────────────────────────────────
    Chef->>App: click "+ New recipe"
    App->>API: recipe.create({ title: "" })
    API->>DB: INSERT recipe (title='', status='draft')
    DB-->>API: { externalUid }
    API-->>App: { externalUid }
    App->>App: router.push(/recipes/{uid}?mode=edit&new=1)
    Note over App: title input auto-focused (new=1 param)

    %% ── Set title ─────────────────────────────────────────────────────────────
    Chef->>App: type title, submit
    App->>API: recipe.update({ externalUid, title })
    API->>DB: UPDATE recipe SET title = …
    API-->>App: { success: true }
    App->>API: recipe.get({ externalUid })
    DB-->>API: recipe + ingredients[] + steps[]
    API-->>App: recipe data
    Note over App: URL cleaned to ?mode=edit (drops new=1)

    %% ── Add ingredient ────────────────────────────────────────────────────────
    Chef->>App: click "+ Add ingredient"
    App->>App: show IngredientForm inline
    Note over App: Form fields: count, quantity, unit,<br/>modifier, food item (typeahead), note
    Chef->>App: fill in fields, click Save
    App->>API: recipe.addIngredient({ externalUid, foodItemId, count,<br/>quantity, unitId, modifier, variantText, note })
    API->>DB: INSERT recipe_ingredient (position = MAX + 1)
    API-->>App: { id }
    App->>API: recipe.get (refetch)
    API-->>App: updated recipe

    %% ── Edit ingredient ───────────────────────────────────────────────────────
    Chef->>App: click Edit on a row
    App->>App: expand IngredientForm panel below row
    Chef->>App: change fields, click Save
    App->>API: recipe.updateIngredient({ id, externalUid, … })
    API->>DB: UPDATE recipe_ingredient
    API-->>App: { success: true }
    App->>API: recipe.get (refetch)

    %% ── Add text ingredient ───────────────────────────────────────────────────
    Note over Chef,App: For unmeasured items (e.g. "Salt and pepper to taste")
    Chef->>App: click "+ Add text ingredient"
    Chef->>App: type free-form text, Save
    App->>API: recipe.addIngredient({ externalUid, name, kind: "text" })
    API->>DB: INSERT recipe_ingredient (kind='text')
    API-->>App: { id }

    %% ── Add section divider ───────────────────────────────────────────────────
    Chef->>App: click "+ Add section"
    Chef->>App: type label, Enter / Save
    App->>API: recipe.addDivider({ externalUid, label })
    API->>DB: INSERT recipe_ingredient (kind='section')
    API-->>App: { id }

    %% ── Reorder ingredients ───────────────────────────────────────────────────
    Chef->>App: drag ingredient row (dnd-kit)
    App->>App: optimistic reorder in local state
    App->>API: recipe.reorderIngredients({ externalUid, ids[] })
    API->>DB: UPDATE recipe_ingredient SET position = … (parallel)
    API-->>App: { success: true }
    App->>API: recipe.get (refetch)

    %% ── Add step ──────────────────────────────────────────────────────────────
    Chef->>App: click "+ Add step"
    App->>App: show StepEditor textarea (min 1/3 viewport height)
    Chef->>App: type instruction (markdown supported), optional note, Save
    App->>API: recipe.addStep({ externalUid, instruction, note })
    API->>DB: INSERT recipe_step (kind='step', position = MAX + 1)
    API-->>App: { id }
    App->>API: recipe.get (refetch)

    %% ── Mark ready ────────────────────────────────────────────────────────────
    Chef->>App: click "Ready"
    App->>API: recipe.update({ externalUid, status: "ready" })
    API->>DB: UPDATE recipe SET status = 'ready'
    API-->>App: { success: true }
```

## Ingredient row types

| Kind | DB `kind` | What it stores |
|------|-----------|----------------|
| Structured ingredient | `ingredient` | foodItemId, count/quantity, unitId, modifier, variantText, note |
| Free-form text | `text` | name (raw string only) |
| Section divider | `section` | name (label), no measurements |

## Key files

| File | Role |
|------|------|
| `app/app/app/(shell)/recipes/page.tsx` | Recipe list + create button |
| `app/app/app/(shell)/recipes/[uid]/page.tsx` | Recipe editor — all ingredient/step mutations |
| `app/app/app/(shell)/recipes/[uid]/_components/ingredient-form.tsx` | IngredientForm, typeahead food item picker |
| `app/api/src/routers/recipe.ts` | All recipe mutations |

## Notes

- Every mutation triggers a `recipe.get` refetch — no local optimistic state for ingredients/steps (except drag reorder which uses local state while the API call is in-flight)
- Steps support Markdown — rendered with ReactMarkdown in preview mode
- Drag-and-drop via `@dnd-kit/core` with a 5px activation distance to avoid accidental drags
- Delete recipe is only accessible from the title edit form (not a standalone button) — requires two clicks
