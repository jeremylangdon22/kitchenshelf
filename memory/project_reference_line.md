---
name: reference_line surfacing in UI
description: User interest in displaying the original imported ingredient line in the recipe UI
type: project
---

`recipe_item.reference_line` stores the raw ingredient string from the original PDF/HTML import, unconditionally on every imported ingredient. Already populated — no schema work needed.

**Why:** User wants to surface it in the UI at some point (mentioned 2026-05-07).
**How to apply:** When the user asks about showing import context or original ingredient text in the recipe editor or elsewhere, `reference_line` is already available in the `recipe.get` query response.
