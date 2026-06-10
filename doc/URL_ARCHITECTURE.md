# Gourmise — URL Architecture

## Domains

| Subdomain | Purpose |
|---|---|
| `www.gourmise.net` | Landing page (public) |
| `app.gourmise.net` | Chef-facing application (Next.js, auth required) |
| `admin.gourmise.net` | Admin (Next.js, Clerk admin role required) |
| `staging.gourmise.net` | Staging environment |

---

## Principles

- All navigation is reflected in the URL — bookmarkable, shareable, deep-linkable
- A recipe has one canonical URL regardless of viewing context (my collection, shared, feed)
- Viewing context (owner, shared recipient, feed viewer) is resolved server-side based on auth
- All app routes are behind Clerk auth — no public access
- Robots blocked via `robots.txt` from day one

---

## robots.txt

All apps (`app`, `admin`, `www`) block all crawlers entirely for now.

```
User-agent: *
Disallow: /
```

---

## URL Structure

### Resource URLs (canonical)

```
/recipes/[slug]-[external_uid]              ← recipe detail
/recipes/[slug]-[external_uid]/merge        ← merge flow
/recipes/[slug]-[external_uid]/print        ← print view
/@[handle]-[external_uid]                  ← chef profile
```

### Browse & Search Surfaces

> **Deferred** — these routes are not yet built. Planned for when public sharing and a global recipe feed are introduced.

```
/collection                           ← my recipes (faceted)
/collection?q=chicken&cuisine=italian&protein=chicken&cut=thigh
/global                               ← global collection
/global?q=pasta&meal-type=dinner
/shared                               ← shared with me
/references?q=miso&actioned=false     ← filtered references
```

### App Routes

```
/recipes                              ← my recipe collection
/references                           ← my references
/pantry                               ← pantry management
/shop                                 ← shopping list
/catalog                              ← my domain (food item catalog)
/profile                              ← chef profile
/import                               ← import flow
```

### Admin Routes

Served from `admin.gourmise.net`. All routes require Clerk auth and `is_admin = TRUE`.

```
/                                     ← redirects to /waitlist
/waitlist                             ← waitlist management
/chefs                                ← chef list + search
/chefs/[uid]                          ← chef detail
/catalog                              ← platform food item catalog
```

---

## Slugs

Both recipes and chef profiles use the same slug pattern — human-readable prefix + stable `external_uid`.

### Recipe Slugs

```
/recipes/my-classic-bolognese-x7k2p
         ↑                    ↑
         derived from title   stable, generated at creation
         updates on rename    never changes — used for lookup
```

- `external_uid` — `VARCHAR(8)`, alphanumeric, generated once at recipe creation (~2.8 trillion combinations)
- Slug prefix — derived from `recipe.title` at render time, lowercase, hyphens, alphanumeric only
- URL lookup is always by `external_uid` only — slug prefix is cosmetic
- Title changes update the slug prefix; old URLs with the old prefix still resolve via `external_uid`

### Chef Profile Slugs

```
/@rebecca-x7k2p
   ↑       ↑
   handle  stable external_uid, generated at account creation
```

- `external_uid` — `VARCHAR(8)`, same pattern as recipe
- Handle is the display name — chef-chosen, **mutable**, not unique (two chefs can share a handle)
- Slug is derived at render time: `{normalized-handle}-{external_uid}` (e.g. `chef-john-x7k2p`)
- URL lookup is always by `external_uid` — handle changes don't break existing URLs

### Data Model

```
recipe
  external_uid  VARCHAR(8)   ← stable public identifier, unique, generated at creation

chef
  external_uid  VARCHAR(8)   ← stable public identifier, unique, generated at account creation
  handle                     ← mutable slug prefix, unique across platform
```

---

## Facet Encoding

Active facets encoded as flat query string parameters:

```
?q=chicken&cuisine=italian&protein=chicken&cut=thigh&diet=gluten-free&status=draft
```

- Multiple values within a facet: `&cuisine=italian,japanese`
- AND between facet groups, OR within a group

---

## Future: Public Recipe URLs

Deferred. When public sharing is enabled, canonical recipe URLs (`/recipes/[slug]-[external_uid]`) work without auth for recipes explicitly marked public. Not in v1 — all routes require auth at launch.
