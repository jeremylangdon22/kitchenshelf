# Gourmise — Conventions

Decisions made once, applied everywhere. When in doubt, check here before inventing a pattern.

---

## Database

### Naming
- Table names: `snake_case`, singular (e.g. `recipe`, `ingredient_group`, `recipe_category`)
- Column names: `snake_case`, singular (e.g. `note`, not `notes`; `serving_count`, not `servings`)
- Foreign keys: `{referenced_table}_id` (e.g. `chef_id`, `recipe_id`)
- Self-referencing FKs: descriptive prefix (e.g. `parent_facet_id`)

### Public Identifiers
- `external_uid VARCHAR(8)` — stable, alphanumeric, generated once at creation, never changes
- Used in all public-facing URLs for recipes, chefs, and kitchens
- Lookup is always by `external_uid` — human-readable slug prefixes are cosmetic only
- `external_clerk_uid` — Clerk's user ID, stored on `chef` for auth lookup
- **Generation:** `nanoid` with a custom lowercase alphanumeric alphabet (`0-9a-z`), length 8
  ```typescript
  import { customAlphabet } from 'nanoid'
  const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz'
  export const generateExternalUid = customAlphabet(alphabet, 8)
  ```
- Generated in the application layer (not a DB default) — lives in `lib/db`

### Relationships between content entities

**Always use join tables** for associations between content entities (recipe, post, reference, etc.). Never put a FK directly on a content entity pointing to another content entity.

- ✓ `recipe_reference (recipe_id, reference_id)` — recipe ↔ reference
- ✓ `post_reference (post_id, reference_id)` — post ↔ reference
- ✗ `reference.post_id` — direct FK on a content entity

Direct FKs on content entities create invisible cascade chains: truncating a recipe can silently wipe unrelated references via `post_id`. Join tables keep entities independent — truncating either side leaves the other untouched.

### Audit Columns
- Every table has `created_at` and `updated_at`
- `deleted_at` on tables that support soft delete (`chef`)
- **Audit columns are never used for application logic** — they are observability only
- Application state gets explicit columns: `actioned_at`, `shared_at`, `revoked_at`, `cooked_at`

### Enums (stored as strings)
- `recipe.status`: `draft | published`
- `recipe_share.scope`: `feed | chef | kitchen`
- `import_job.status`: `pending | scraping | parsing | complete | failed`
- `import_job.input_type`: `url | file | email | post`
- `kitchen_chef.role`: `admin | member`
- `item.kind`: `food | supply | household`

### Schema Boundaries

The database has two schemas with distinct permission boundaries:

- **`core`** — all authenticated app data. Only accessible to credentialed app users. This is where the vast majority of tables live.
- **`public`** — unauthenticated / public-facing tables. Writable by the public-facing application without app-level auth. Currently: `waitlist`.

When a visitor submits the waitlist form, the unauthenticated API writes directly to `public.waitlist`. Everything behind a login goes in `core`.

New tables belong in `core` unless they must be written to by an unauthenticated caller.

### Migrations
- If it can be version-controlled, it should be — prefer migrations over manual DB/Snowflake setup steps
- Tool: Flyway
- Location: `lib/db/migrations/`
- Versioned: `V{n}__{description}.sql`
- Repeatable: `R__{description}.sql` (views, tsvector triggers)
- **Every migration must be backwards compatible** — additive only
- Destructive changes (drop column, rename) only after all referencing code is removed and deployed

#### Migration Examples

```sql
-- V1__create_recipe.sql
CREATE TABLE recipe (
    id          BIGSERIAL PRIMARY KEY,
    external_uid VARCHAR(8) NOT NULL UNIQUE,
    chef_id     BIGINT NOT NULL REFERENCES chef(id),
    title       TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'draft',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- V2__add_recipe_description.sql
ALTER TABLE recipe ADD COLUMN description TEXT;

-- R__recipe_search_trigger.sql (repeatable — re-runs when file changes)
CREATE OR REPLACE FUNCTION recipe_search_vector_update() RETURNS trigger AS $$
BEGIN
    NEW.search_vector := to_tsvector('english', coalesce(NEW.title, ''));
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER recipe_search_vector_trigger
BEFORE INSERT OR UPDATE ON recipe
FOR EACH ROW EXECUTE FUNCTION recipe_search_vector_update();
```

### Rich Text Fields
The following `TEXT` columns store **Markdown** — rendered in the UI, stripped before FTS indexing:
- `chef.bio`
- `recipe.description`
- `recipe.note`
- `step.instructions`

All other `TEXT` columns are plain text.

### Full-Text Search
- `search_vector tsvector` columns are maintained by DB trigger, not application code
- Markdown is stripped from markdown fields before indexing
- Triggers are Flyway repeatable migrations (`R__`)

---

## Food Item Catalog

### Item naming

**Item names are grocery-list names.** A chef's grocery list shows item names directly, so names must read naturally in a shopping context. This drives two rules:

1. **Countable items use the plural form** — you write "Lemons", "Carrots", "Bagels" on a list, not "Lemon", "Carrot", "Bagel".
2. **Mass nouns stay as-is** — items measured by weight or volume rather than count don't pluralize meaningfully: Garlic, Corn, Asparagus, Celery, Fennel, Broccoli, Cauliflower, all fresh herbs (except Bay Leaves), all squash varieties (Zucchini, Butternut Squash, etc.).

**Test:** would a chef write "Lemons" (not "Lemon") on a grocery list? If yes → plural.

### Irregular plurals

When the plural is not a simple +s, set `ingredient_singular_name` explicitly on the row so recipe display ("1 Lemon" vs "2 Lemons") works correctly without guessing:

| Pattern | Example | singular | plural |
|---|---|---|---|
| -y → -ies | Berries | Berry | Berries |
| -o → -oes | Potatoes, Tomatoes, Mangoes | Potato | Potatoes |
| -ch/-sh → -ches/-shes | Peaches, Radishes, Toothbrushes | Peach | Peaches |
| -f → -ves | Bay Leaves | Bay Leaf | Bay Leaves |
| -vy → -vies | Anchovies | Anchovy | Anchovies |

Regular +s words (Lemons, Carrots, Bagels) don't need explicit overrides.

### Adding new items

When adding to `R__seed_food_items.sql`:
1. Apply the plural/mass-noun rule above
2. Add an `ingredient_singular_name` UPDATE after the INSERT block if the plural is irregular
3. If renaming existing items, add a matching `V{n}__description.sql` migration with simple `UPDATE item SET name = ...` statements scoped to `WHERE chef_id IS NULL AND is_seeded = TRUE`

---

## CSS & Design Tokens

### Token architecture

Design tokens live in `lib/ui/src/tokens.css` — single source of truth for all colors. Each app's `globals.css` imports this file and registers thin `--color-*` aliases in a Tailwind v4 `@theme inline` block so Tailwind utilities (`text-ink`, `bg-surface`, etc.) work throughout.

Two layers:
- `--base-color-*` — raw values in `:root`, overridable per segment or media query
- `--color-*` — Tailwind theme aliases that reference the base values (`--color-ink: var(--base-color-ink)`)

### Token naming

Tokens are namespaced by segment prefix: `--base-color-*` is the default set. Future per-section overrides follow the same structure with a different prefix (`--pantry-color-*`, `--shop-color-*`, etc.) and override `--color-*` at the component scope:

```css
.pantry {
  --pantry-color-accent: #22c55e;
  --color-accent: var(--pantry-color-accent);
}
```

### Available tokens

| Token | Role |
|---|---|
| `ink`, `ink-secondary`, `ink-muted`, `ink-subtle`, `ink-faint` | Text — primary → near-invisible |
| `surface`, `surface-subtle`, `surface-raised`, `surface-inverse` | Backgrounds |
| `line-subtle`, `line`, `line-strong`, `line-selected`, `line-inverse` | Borders / dividers |
| `ring`, `ring-subtle` | Focus rings |
| `accent`, `accent-surface`, `accent-line`, `accent-ink`, `accent-ink-strong`, `accent-ink-heavy` | Amber brand / staple / warning |
| `danger-ink` | Errors and destructive actions |
| `imported-ink`, `imported-ink-subtle` | Imported recipe content |
| `success` | Positive states |

### Adding a new token

1. Add `--base-color-{name}` to `lib/ui/src/tokens.css`
2. Add `--color-{name}: var(--base-color-{name})` to the `@theme inline` block in each app's `globals.css`
3. Use `text-{name}`, `bg-{name}`, `border-{name}` etc. in components

### Mobile darkening

`tokens.css` includes a `@media (max-width: 768px)` block that shifts `ink-muted`, `ink-subtle`, `ink-faint`, `line-subtle`, and `line` one shade darker for readability on small screens. Adjust values there — no component changes required.

### Raw Tailwind color classes

Hardcoded Tailwind color classes (`text-zinc-500`, `bg-amber-100`, etc.) are not used in component files — always use token-based classes instead. The only exceptions are hover/focus states that reference a shade without a resting-state token (e.g. `hover:bg-zinc-700` on dark buttons, `hover:border-zinc-500` on pill inputs).

---

## TypeScript & API

### tRPC
- All client-server communication goes through tRPC — no direct REST calls from the frontend
- Router type is defined in `app/api` and imported by `app/app` for end-to-end type safety
- No code generation — types flow automatically
- **Procedure naming:**
  - Queries: `get`, `list`, `search`, `scale`
  - Mutations: `create`, `update`, `delete`, `add`, `remove`, `publish`, `unpublish`, `share`, `revoke`, `confirm`, `start`
- **Routers:** `waitlist`, `admin`, `recipe`, `chef`, `reference`, `grocery`
- `waitlist.join` is the only unauthenticated procedure — all others require a valid Clerk session
- **OpenAPI meta:** every procedure must include `.meta({ openapi: { method, path, tags, summary, protect } })` — procedures without it are silently omitted from Swagger docs; the OpenAPI spec is at `/openapi.json` and the Swagger UI is embedded in the admin app at `/api-docs`
  - `protect: true` on all authenticated procedures; omit on `waitlist.join`
  - Paths follow REST conventions: `GET` for queries, `POST`/`PATCH`/`DELETE` for mutations
  - Tags map to router names: `Waitlist`, `Admin`, `Chef`, `Recipes`, `References`, `Shop`
- **Zod imports:** router files import from `zod` (Zod 4)
- `admin.*` procedures check Clerk admin role — return 403 if not admin
- `admin.activateWaitlist` / `admin.deactivateWaitlist` — set `waitlist.activated_at` to grant or revoke chef access
- `admin.listItems` — fetch the item catalog (seeded + chef-created)
- `admin.createItem` — create a new platform-wide item directly
- `admin.updateItem` — edit name, `catalog_id`, `kind`, `ingredient_singular_name`
- `admin.deleteItem` — remove an item
- `admin.setItemSuppression` / `admin.setItemSuppressionBulk` — suppress/unsuppress items for a chef
- `admin.listItemSuppressions` — list all chef item suppressions
- `admin.listChefItemUsage` — show which chefs use each item

### File Naming
- TypeScript source files: `kebab-case.ts`
- React components: `PascalCase.tsx`
- Test files: co-located with source, same name + `.test` suffix
  - `kebab-case.test.ts`
  - `PascalCase.test.tsx`

### Shell Components
Each authenticated Next.js app has a `{App}Shell` component that owns the nav bar and wraps `{children}`:
- `app/app` → `AppShell.tsx`
- `app/admin` → `AdminShell.tsx`
- `app/www` is a public site — no shell needed

### Environment Config
- All environment variables loaded and validated in `lib/config`
- No `process.env` access outside of `lib/config`
- Secrets sourced from AWS SSM Parameter Store in deployed environments

### Error Responses

tRPC errors use standard TRPCError codes:

| Code | HTTP | When |
|---|---|---|
| `UNAUTHORIZED` | 401 | No valid Clerk session |
| `FORBIDDEN` | 403 | Authenticated but not permitted (wrong chef, not admin) |
| `BAD_REQUEST` | 400 | Invalid input — include a descriptive message |
| `NOT_FOUND` | 404 | Resource does not exist or is not visible to this chef |
| `INTERNAL_SERVER_ERROR` | 500 | Unexpected failure |

- Never expose internal error details (stack traces, DB errors) in production responses
- `BAD_REQUEST` messages are user-facing — write them clearly
- Draft recipes submitted to `recipe.share()` or `post.create()` return `BAD_REQUEST`: "Recipe must be published before sharing"

---

## Monorepo

### Directory Structure
```
app/
  app/      ← Next.js chef-facing app → http://localhost:3001
  api/      ← Fastify API server     → http://localhost:3003
  admin/    ← Next.js admin app      → http://localhost:3002
job/        ← background Lambda functions
lib/        ← shared internal packages
test/       ← cross-package test suites, fixtures
```

### Package Naming
- pnpm packages: `@gourmise/{name}` (e.g. `@gourmise/db`, `@gourmise/ui`)

### Unit Tests
- Co-located with source files within each package
- Cross-package integration tests live in `test/integration/`
- E2E tests live in `test/e2e/`
- Nightly drift tests live in `test/drift/`

---

## Git & CI/CD

### Branches
- `main` — protected, auto-deploys to staging on merge
- Feature branches: `{type}/{description}` (e.g. `feat/recipe-search`, `fix/auth-redirect`)
- Production deploy: tagged release (`git tag v1.2.3`)

### Commit Messages
- Imperative mood: "Add recipe search" not "Added recipe search"
- Scope optional: `feat(search): add ingredient facet filtering`

### Deploy Order
Migrations → API Lambda → job Lambdas → frontend

This ensures old code always runs against a schema it understands.
