# Gourmise — Product Requirements

**Domain:** gourmise.net

## Overview

A multi-user recipe management platform where chefs manage their own personal recipe collections. The platform distinguishes between two types of content:

- **Recipes** — a chef's own recipes, built and refined over time, living in their personal collection
- **References** — reference material (web pages, uploads, platform shares) that inspires and feeds into recipes

References are not the product — Recipes are. References serve as research.

---

## Feature Areas

- [PRD_chefs.md](PRD_chefs.md) — public pages, waitlist, accounts, chef profiles, auth flow
- [PRD_recipes.md](PRD_recipes.md) — recipe structure, import, editing, cook log, scaling
- [PRD_references.md](PRD_references.md) — reference library, inbox, email submission
- [PRD_merging.md](PRD_merging.md) — merge workflow (source recipe → existing recipe)
- [PRD_catalog.md](PRD_catalog.md) — categories, food item catalog, facets
- [PRD_sharing.md](PRD_sharing.md) — sharing, feed, posts, importing shared recipes
- [PRD_shop.md](PRD_shop.md) — shopping list, pantry, collections
- [PRD_ui.md](PRD_ui.md) — navigation, key screens, search, print, URL structure
- [PRD_admin.md](PRD_admin.md) — chef management, waitlist, food catalog review, platform config

**Data model:** see [ERD.md](ERD.md)  
**Tech stack & architecture:** see [CLAUDE.md](../CLAUDE.md) and [doc/](.)

---

## Deferred Features

| Feature | Notes |
|---|---|
| Reference recipe change notifications | Notify user when an imported platform recipe is updated by its author |
| Shared recipe notifications | Notify user when a recipe is shared directly with them |
| Recently cooked aggregate view | Feed of cooking activity across all recipes |
| Recipe variants | Child recipes linked to a parent (e.g. "My Bolognese — Summer Variant") |
| Native mobile app | PWA first; native app short-term goal. Mobile use cases: camera → reference, email → reference, read recipes, share URL → reference. Business logic stays server-side. |
| Cookbook / non-URL reference management | Manual entry of cookbook/magazine recipes without a URL |
| Additional OAuth providers | GitHub, Apple, etc. |
| Handle changes UI | Handle is mutable via `external_uid` routing — UI to change handle needed |
| Chef directory | Browse all chefs on the platform |
| Public recipe URLs | Share a recipe URL with non-logged-in users. Deferred — all routes require auth at launch. |
| Automatic ingredient substitutions | Chef preference profile: always substitute X for Y on import (e.g. GF flour for AP flour) |
| Kitchen groups | A group of chefs (e.g. restaurant kitchen, catering team) that can share recipes. `kitchen` + `kitchen_chef` tables are in the schema. Wire up `recipe_share.shared_with_kitchen_id` and build kitchen management UI. |
| Merge flow | Split-screen merge UI — use a source recipe to augment an existing recipe. See `MERGE_FLOW_ARCHITECTURE.md`. |
| Print view | `/recipe/[slug]-[external_uid]/print` — clean print-optimized page with scaling. See `PRINT_SCALING_ARCHITECTURE.md`. |
| URL migration | Implement intended `/recipe/[slug]-[external_uid]` canonical URL pattern; current routes use `/recipes/[uid]`. See `URL_ARCHITECTURE.md`. |
| Pantry management UI | Full pantry management, staple list view, low-item tracking — see `PRD_shop.md` |
| Collections | Reusable named item/recipe bundles attachable to a shop — see `PRD_shop.md` |
| Free tier + monetization | Freemium model: free tier capped at 5 recipes + 5 references (limits never remove existing content — only gate adding more). Paid tiers: **Home Chef** (unlimited, ~$8/mo) and **Kitchen** (unlimited + team features, B2B per seat). Kitchen groups are the primary B2B revenue driver. Growth mechanic: "refer a friend, get 5 more recipes." Implementation: add `tier (free \| home_chef \| kitchen)`, `recipe_limit INTEGER`, `reference_limit INTEGER` to `chef` — `NULL` = unlimited. Enforcement in `recipe.create` and `reference` tRPC procedures. No limits enforced at launch — all chefs default to `NULL` (unlimited) until free signups open. |
