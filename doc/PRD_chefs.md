# Chefs — Product Requirements

## Public Pages & Waitlist

The following pages are publicly accessible and crawlable by search engines:

- **Home / landing page** — describes Gourmise, value prop, screenshots
- **Waitlist** — email capture form for interested chefs; optional note field ("why do you want to join?")

All app routes require authentication. `robots.txt` blocks app routes only — public pages are indexable for SEO.

### Waitlist fields
- `first_name` — required
- `last_name` — required
- `email_address` — required
- `note` — optional free text
- **Bot protection** — honeypot field (hidden, bots fill it in) + Cloudflare Turnstile (invisible CAPTCHA). Both free, zero friction for real users.

---

## Users & Accounts

- Each user has their own private recipe space
- Authentication via Gmail OAuth only (no passwords)
- **Invite only** — access restricted via app-layer allowlist (`waitlist.activated_at`, managed via admin UI)
- No cross-user visibility by default — all recipes are private unless explicitly shared

---

## Chefs

Logged-in users are referred to as **Chefs** throughout the platform.

### Finding a Chef
- Search by handle or display name
- Look up by email address (email used as lookup key only — not displayed)
- Both methods used primarily for the direct recipe sharing flow

---

## Chef Profiles

Each user has a profile visible to all logged-in platform users:

- **First name + Last name** — real identity, shown on the platform
- **Handle** — unique, URL-safe brand/persona name (letters, numbers, hyphens only, 3–30 characters). Required before publishing a first recipe. Auto-suggested from first_name + last_name at signup. Profile URL: `gourmise.net/@handle-external_uid`. Mutable — `external_uid` is the stable lookup key, so handle changes don't break existing URLs.
- **Display name** — self-managed
- **Avatar photo** — self-managed upload
- **Bio** — free text, self-managed
- **Links** — separate links section (e.g. restaurant, Instagram, personal site)
- **Email address** — from Clerk, immutable, kept private, never displayed. Cannot be changed within Gourmise — owned by Google/Clerk.
- **Submission email addresses** — additional addresses from which the chef can submit references via email to `save@recipes.gourmise.net`
- **Published recipes** — all recipes the chef has shared to the global collection

Profiles are visible to logged-in users only, not publicly accessible.

---

## Auth Flow

1. Chef visits gourmise.net → redirected to Clerk hosted sign-in
2. Gmail OAuth completes → Clerk checks allowlist
3. Clerk issues JWT session token
4. Next.js middleware validates JWT on every request via Clerk SDK — unauthenticated requests redirected to sign-in
5. Frontend passes JWT in Authorization header on all tRPC calls
6. Fastify validates JWT locally via Clerk SDK (cryptographic check, no network call, no per-request cost)
7. API extracts `external_clerk_id`, looks up chef record in Postgres, attaches to request context
8. tRPC procedures access authenticated chef via context

### First Login
1. Clerk auth succeeds but no chef record exists in DB
2. API checks `waitlist` for the chef's email with `activated_at IS NOT NULL` — no match → 403
3. Match → API creates chef record (`external_clerk_uid`, `email_address`)
4. Frontend detects new chef → shows welcome and profile setup screen
