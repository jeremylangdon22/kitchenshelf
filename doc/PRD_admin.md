# Admin — Product Requirements

A Next.js app at `admin.gourmise.net`. Admin role controlled via Clerk.

---

## Chef Management

- List of all chefs on the platform (name, email address, joined date)
- Per-chef stats: recipe count, published recipe count
- Ability to remove a chef (**soft delete**)
  - Chef is deactivated — profile no longer visible, recipes removed from feed
  - Data retained for analytics purposes
  - Imported copies in other chefs' collections are unaffected
  - Handle is reserved and not freed up

---

## Waitlist & Allowlist

- View and manage waitlist submissions
- Invite chefs by setting `waitlist.activated_at` — gates first login

---

## Food Catalog

- Browse and manage the `item` / `catalog` hierarchy
- Add, edit, and reorganize catalog nodes at any tier
- Chef-created items have `chef_id` set; platform-wide items have `chef_id = null`
- Admin can promote a chef-created item to platform-wide by setting `chef_id = null`
- Admin can merge duplicate items — point all references to the canonical entry, delete the duplicate
- Admin can suppress items per chef via `chef_item`

---

## Platform Config

- Manage `platform_config` settings (e.g. `post_expiry_days`)

---

## API Docs

- Swagger UI embedded at `/api-docs` (admin-only page, not accessible to chefs)
- Automatically fetches the Clerk JWT and injects it into every API request via a `requestInterceptor`, refreshed every 55 s — no manual token copy-paste required
- The Authorize button is hidden via a Swagger UI plugin — auth is fully automatic through the interceptor, so there is no manual token UI to expose
- Backed by the OpenAPI spec served at `/openapi.json` on the API server
- Allows admins to explore and call any API endpoint directly from the browser
