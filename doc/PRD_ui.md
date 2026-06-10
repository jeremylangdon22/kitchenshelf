# Recipe Box UI — Product Requirements

## Navigation Structure

Navigation is split by breakpoint:

**Desktop top nav:**
- **My Recipes** — browse and search your recipes
- **References** — your reference library (with inbox filter)
- **My Domain** — personal food item catalog
- **Profile** — edit your chef profile

**Mobile bottom tab bar (fixed):**
- **Recipes** · **References** · **Pantry** · **Shop** · **Profile**

Pantry and Shop are intentionally absent from the desktop nav — they are mobile-first tools. They remain accessible on desktop via direct URL. My Domain is absent from the mobile tab bar; accessible via direct URL on mobile.

---

## Key Screens

1. **First login** — welcome screen, prompt to set up profile (display name, avatar). Handle prompted on first publish attempt.
2. **My Collection (home)** — category group/category browse on the left, recipe cards on the right, search bar at top, status facet (Draft/Published)
3. **Recipe detail** — photo gallery, ingredients (grouped), steps (grouped), notes, cook log (private). Edit, delete, share, scale, print actions.
4. **Import flow** — enter URL or upload file → parsing in progress → split-screen review (parsed fields left, source material right) → confirm and save
5. **Merge flow** *(deferred — see `MERGE_FLOW_ARCHITECTURE.md`)* — select reference → split-screen diff view (recipe + incoming left, source material right) → cherry-pick ingredients/steps → confirm
6. **Feed** — reverse-chronological posts from followed chefs; each post shows body, optional recipe card, photos, like count, comments
7. **Chef profile** — avatar, handle, bio, links, follower/following counts, posts, published recipes, submission email management; follow/unfollow button when viewing another chef's profile
8. **Admin** — chef list with stats, soft delete action

---

## Browsing

- Primary navigation: category group → category → recipe list
- Recipes with no category surface in an **Uncategorized** bucket
- Recipe list shows: **primary photo**, **title**, and **categories**
- Global collection has the same browse-by-category view, with chef handle/name shown on each card

---

## Print View

> **Deferred** — not yet built. See `PRINT_SCALING_ARCHITECTURE.md` for the intended design.

- Accessed via `/recipe/[slug]-[external_uid]/print` or `?servings=N` for scaled print
- Clean, print-optimized page — chef uses browser native print
- **Includes**: title, chef name, serving count, diet categories, description, ingredients (grouped, scaled), steps (grouped), recipe notes, primary photo
- **Excludes**: cook log, edit/share controls, navigation chrome, non-diet categories, additional photos

---

## Search

- Faceted search — keyword (optional) + filters that narrow results, all on one screen
- **Facets:**
  - Scope: my collection, shared with me (or any combination)
  - Category groups (Cuisine, Meal Type, Diet, Seasons, Equipment, Occasion) — each group is a facet
  - Ingredient facet tree (`item` hierarchy via `catalog`) — tree-checkbox selection; parent node selects all descendants
  - Status (Draft / Published) — my collection only
  - Reference actioned status — references library only
  - Field targeting: title, ingredients, notes (or all)
- Facet counts shown per option (e.g. "Italian (12)")
- Active facets encoded in URL query string — bookmarkable and shareable

---

## URL Structure

- All routes require authentication — no public access
- `robots.txt` blocks all crawlers
- Canonical recipe URL: `/recipe/[slug]-[external_uid]`
  - Slug derived from title at render time (updates on rename)
  - `external_uid` is stable (8-char alphanumeric, generated at creation, used for lookup)
- See `URL_ARCHITECTURE.md` for full URL structure
