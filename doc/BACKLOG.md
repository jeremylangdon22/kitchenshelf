# Backlog

## Active

1. **Recipe photo management on recipe page** ✓ — photos shown on recipe page; edit mode shows thumbnail grid with per-photo delete (matching reference editor UX)
2. **Food item catalog maturity** — ongoing improvements to the food item catalogue:
   - **`item_alias` and `item_part`** ✓ tables exist, seeded, wired into import parser and display
   - **`variant_text` column on `recipe_ingredient`** ✓ column exists, shop display done, ingredient form (add + edit) supports it
   - **add-from-search UX** — category selection integration with catalog tree
   - **Category placement help in TreePicker** — when creating a new food item, the tree picker shows all categories collapsed; should search/filter within the tree
   - **Decided/not building:** no `item_variant` table; Fresh/Dried Basil and EVOO/Olive Oil are separate items (rule: not interchangeable = separate item); no `is_preferred` flag — superseded by ingredient name mapping (see deferred)

## Deferred — revisit later

### Recipe editor UX

1. **Paste multiline ingredients/steps in recipe editor** — in the recipe editor, allow pasting a block of text (multiple lines) into the ingredient or step input; each line becomes a separate ingredient or step, running through the same parser as import
2. **Inline add buttons in recipe editor** — move "+ Add ingredient", "+ Add section", and "+ Add step" inline (e.g. appearing between rows or at the bottom of each list) rather than as separate fixed controls; makes insertion feel contextual and positional
3. **Recipe photo management — upload and rearrange** — edit mode currently shows thumbnails with delete; needs: upload new photos directly on the recipe page (drag-and-drop or file picker), reorder via drag-and-drop (updating `position`), set primary photo; mirrors the reference photo editor UX
4. **Recipe reference management** — recipe page currently shows the source link for the linked reference but has no UI to add, remove, or swap references after initial import; needs: list attached references in edit mode, attach additional references (search existing or create new), remove a reference, reorder when multiple are attached

### Recipe features

5. **Equipment and Supplies section on recipes** — a new section displayed before Ingredients and Directions, split into two subsections: (1) **Equipment** — things you use but don't buy (e.g. "9-inch sauté pan", "pastry brush", "stand mixer"); free-text or a new `recipe_equipment` table, not backed by the food item catalog; (2) **Supplies** — purchasable items that appear on the shopping list (e.g. parchment paper, aluminum foil, skewers); these already exist as `kind = 'supply'` items in the catalog and can reuse `recipe_item`; UI for display and editing in both view and edit modes
6. **Recipe yield + multiplier** — add `yield_quantity` (numeric) and `yield_unit` (text) to the `recipe` table; display yield on recipe page with a multiplier control that scales all ingredient quantities client-side; structured fields (not free text) to enable math
7. **Unit conversion and recipe scaling** — `unit_conversion` table exists (schema in V1) but is unpopulated; seed conversions (e.g. 3 tsp → 1 Tbsp, 16 Tbsp → 1 cup) and build a recipe multiplier UI that scales all ingredient quantities, converting units where possible (e.g. 1.5× a recipe that calls for 2 Tbsp becomes 3 Tbsp, not 1.5×2 Tbsp)
8. **Recipe source display improvements** — basic source link is live (↗ title below recipe title); improvements: backfill `recipe_reference` for recipes imported before this feature; handle multiple sources; richer display (favicon, domain, styled card); also consider surfacing source in print view
9. **Print view** — `/recipe/[slug]-[external_uid]/print` routes not yet built; see `doc/PRINT_SCALING_ARCHITECTURE.md`
10. **Merge flow** — split-screen merge UI not yet built; see `doc/MERGE_FLOW_ARCHITECTURE.md` for intended design

### Shopping

11. **Manual shop additions via collections** — manual items will live in a reusable `collection` (e.g. "Weekly extras", "Costco run") attached to the shop; schema: `collection`, `collection_item`, `collection_recipe`, `shop_collection`; `shop_item` gets a `collection_item_id` FK as the third provenance type; UI: create/edit a collection, attach it to the shop, items appear on the shopping list; also: "Add to Shop" / "Remove from Shop" toggle on recipe pages is not yet built in the app UI (API already has `grocery.addRecipe` / `grocery.removeRecipe`); when a staple is marked purchased, increment a `purchase_count` on `pantry_item` — use this later to sort pantry staples by popularity
12. **Shop router integration tests** — add `test/integration/src/trpc.grocery.test.ts` covering `list`, `toggleItem`, `addRecipe`, `removeRecipe` against the real DB; no coverage exists for the rewritten `shop_item_status`-based logic

### Import & ingest

13. **Better PDF extraction** — current `unpdf`-based approach is limited; evaluate a better PDF-to-text solution for recipe import
14. **Email ingest: handle attachments and PDFs** — handler only extracts URLs from email body; photo/PDF submission is a no-op
15. **Recipe import test suite** — PDF/HTML extraction test suite (see `lib/ingest/CLAUDE.md` for plan)
16. **Email bug reports via screenshot** — extend email ingest to accept screenshot attachments sent to a dedicated address (e.g. `report@recipes.gourmise.net`); open questions: where screenshots land (S3 bucket vs. admin panel display), what metadata to capture (subject as description, sender, timestamp), and whether to use a separate address or route within the existing `save@` handler
17. **Ingredient name mapping** — a mapping/substitution layer applied at import time: (a) lookup normalization (Rocket → Arugula, EVOO → Olive Oil) so imported names resolve to canonical catalog items; (b) personal substitutions (Flour → Gluten Free Flour) that override on a per-chef basis; replaces the dropped `item_alias`/`is_preferred` approach; needs schema design (mapping table vs. chef-owned overrides)

### Infrastructure & ops

18. **Workspace-wide ESLint** ✓ — root `eslint.config.mjs` with TypeScript-ESLint + scoped Next.js rules; all packages pass except `job/scraper` and `job/parser` (missing node_modules, deferred)
18a. **Fix CI typecheck failure** — `@gourmise/parser` (and likely `@gourmise/scraper`) fail `pnpm typecheck` in CI because their `node_modules` are not installed; CI has been red on every run since April; fix by ensuring CI installs dependencies for all workspace packages before typechecking
19. **Sentry error monitoring** — add Sentry to both the Next.js app (frontend errors, hydration issues) and the Fastify API (Lambda); captures errors automatically with stack traces and user context before users report them; free tier sufficient at current scale; integrate with Vercel for source maps
20. **Swagger / OpenAPI docs** ✓ — `trpc-to-openapi` wired in; OpenAPI spec at `/openapi.json`; Swagger UI embedded in admin app at `/api-docs` (auto-injects Clerk JWT so admins can call endpoints directly); all procedures have `.meta({ openapi: {...} })` blocks
21. **Evaluate authentication strategy** — Clerk is right for now but has cost and preview-environment friction at scale; evaluate alternatives before committing further:
    - **Supabase Auth** — open source, self-hostable, generous free tier (50k MAUs), pairs well with Postgres (RLS), can be used standalone without Supabase Postgres
    - **Auth0 (Okta)** — most widely adopted enterprise standard; SAML/SSO, compliance certs (SOC2, HIPAA); free to 7.5k MAUs then scales; required conversation if product goes B2B enterprise
    - **Auth.js** — self-hosted, no per-MAU cost, full control over redirect URLs (eliminates preview environment friction); right long-term answer for consumer scale
    - Key migration enabler already in place: `external_clerk_uid` prefix pattern means user IDs are not deeply coupled to Clerk
22. **Waitlist confirmation email** — no email sent when visitor submits the waitlist form; admin waitlist page now has "Add to Allowlist" and "Send Email" buttons that need to be wired up and tested
23. **Post-v0.14.0 code cleanup** — three stale items surfaced at prod tag:
    - Narrow `z.enum(['ingredient', 'text'])` → `z.enum(['ingredient'])` on `addIngredient` input (`recipe.ts:373`) — `kind='text'` rows were cleaned up in V52, no frontend sends `'text'` anymore
    - Delete unused `GROCERY_ITEM_ADDED` and `GROCERY_ITEM_REMOVED` constants from `lib/db/src/events.ts` — never referenced anywhere post grocery→shop rename
    - Optionally rename `GROCERY_RECIPE_ADDED` → `SHOP_RECIPE_ADDED` in `events.ts` and `grocery.ts` — low priority, only worth doing on an analytics cleanup pass
24. **Explore Vercel PR preview URLs** ✓
25. **Verify Vercel preview deployments are usable** — on the next UI PR, test the preview URLs from the Vercel bot comment; likely blockers: (1) Clerk redirect URLs don't include preview hostnames so login will fail, (2) preview app may be pointed at localhost API; investigate and fix so previews can be used for pre-merge UI testing — Vercel bot comments on every PR with per-project preview URLs; /check-ci now reads the bot comment automatically and reports status without requiring a manual dashboard visit
