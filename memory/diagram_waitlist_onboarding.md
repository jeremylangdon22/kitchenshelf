---
title: Waitlist & Chef Onboarding
updated: 2026-04-20
---

# Waitlist & Chef Onboarding

A visitor requests early access on the www landing page, which writes a waitlist row to the DB after Turnstile verification. An admin then activates the entry in the admin panel and manually adds the email to the Clerk allowlist. Once the user completes Gmail OAuth, Clerk fires a webhook that provisions the chef, pantry, and grocery list in a single transaction. A per-request `provisionMe` fallback runs on every protected page load to catch any cases the webhook missed.

## Waitlist signup

```mermaid
sequenceDiagram
    participant Visitor as Visitor (browser)
    participant CF as Cloudflare Turnstile
    participant WWW as www (Next.js)
    participant API as api (tRPC)
    participant DB as Postgres

    Visitor->>WWW: navigate to www.gourmise.net
    WWW-->>Visitor: landing page ("Coming soon")

    Visitor->>WWW: navigate to /waitlist
    WWW-->>Visitor: form — first name, last name, email, note (optional)

    Visitor->>CF: complete Turnstile challenge (client-side widget)
    CF-->>Visitor: turnstileToken

    Visitor->>WWW: submit form
    WWW->>API: waitlist.join({ firstName, lastName, emailAddress, note, turnstileToken })

    API->>CF: POST /turnstile/v0/siteverify (server-side verify)
    CF-->>API: { success: true/false }
    alt Turnstile failed
        API-->>WWW: BAD_REQUEST
        WWW-->>Visitor: error + Turnstile widget resets
    else Turnstile passed
        API->>DB: INSERT INTO waitlist (email, first_name, last_name, note)<br/>using public DB user (INSERT-only permissions)
        alt Duplicate email
            DB-->>API: unique constraint violation (23505)
            API-->>WWW: "This email address is already on the waitlist."
        else New entry
            DB-->>API: ok
            API-->>WWW: { success: true }
            WWW-->>Visitor: "You're on the list"
        end
    end
```

## Admin activation

```mermaid
sequenceDiagram
    participant Admin as Admin (browser)
    participant AdminApp as admin (Next.js)
    participant API as api (tRPC)
    participant DB as Postgres
    participant Clerk as Clerk dashboard

    Admin->>AdminApp: navigate to / (Waitlist)
    AdminApp->>API: admin.listWaitlist()
    API->>DB: SELECT waitlist WHERE activated_at IS NULL ORDER BY joined_at DESC
    DB-->>API: entries[]
    API-->>AdminApp: entries[]
    AdminApp-->>Admin: table — name, email, note, join date

    Admin->>AdminApp: click "Activate"
    AdminApp->>API: admin.activateWaitlist({ waitlistId })
    API->>DB: UPDATE waitlist SET activated_at = NOW()
    DB-->>API: ok
    API-->>AdminApp: { success: true }
    AdminApp-->>Admin: row shows "Add to Allowlist" + "Send Email" buttons

    Admin->>AdminApp: click "Add to Allowlist"
    AdminApp->>API: admin.addToClerkAllowlist({ waitlistId })
    API->>Clerk: allowlistIdentifiers.createAllowlistIdentifier({ identifier: email, notify: false })
    Clerk-->>API: ok
    API->>DB: UPDATE waitlist SET allowlisted_at = NOW()
    API-->>AdminApp: { success: true }
    AdminApp-->>Admin: "✓ Allowlisted"

    Admin->>AdminApp: click "Send Email"
    AdminApp->>API: admin.sendWaitlistInvite({ waitlistId })
    API->>SES: SendEmailCommand (invite email with app URL)
    SES-->>API: ok
    API->>DB: UPDATE waitlist SET invite_sent_at = NOW()
    API-->>AdminApp: { success: true }
    AdminApp-->>Admin: "✓ Invited"

    Note over Clerk: Only allowlisted emails can complete Gmail OAuth
```

## Sign-up and chef provisioning

```mermaid
sequenceDiagram
    participant User as User (browser)
    participant App as app (Next.js)
    participant Clerk as Clerk
    participant API as api (Fastify/tRPC)
    participant DB as Postgres
    participant WWW as www (Next.js)

    User->>App: navigate to app.gourmise.net
    App->>Clerk: redirect to sign-in
    User->>Clerk: "Sign in with Google" (Gmail OAuth)

    alt Email not on Clerk allowlist
        Clerk-->>User: OAuth blocked — access denied
    else Email on allowlist
        Clerk-->>User: OAuth complete, session created

        %% ── Webhook path (primary) ───────────────────────────────────────────
        Clerk->>API: POST /webhooks/clerk { type: "user.created", … } (Svix signed)
        API->>API: verify Svix signature (CLERK_WEBHOOK_SECRET)
        alt Signature invalid
            API-->>Clerk: 400
        else Valid
            API->>DB: SELECT chef WHERE external_clerk_uid (idempotency check)
            alt Chef already exists
                API-->>Clerk: 200 (no-op)
            else New chef
                API->>DB: BEGIN<br/>INSERT chef (external_uid, external_clerk_uid, email, names, joined_at)<br/>INSERT pantry ("Home", is_default=true)<br/>INSERT grocery ("My Grocery List", is_active=true)<br/>COMMIT
                API->>DB: INSERT chef_event (ACCOUNT_CREATED)
                API-->>Clerk: { received: true }
            end
        end

        %% ── provisionMe fallback (every page load) ───────────────────────────
        User->>App: first protected page load
        App->>API: chef.provisionMe({ email, firstName, lastName })
        API->>DB: SELECT chef WHERE external_clerk_uid
        alt Chef exists (webhook succeeded)
            DB-->>API: chef
            API-->>App: { status: "ok" }
        else Chef not yet provisioned
            API->>DB: SELECT waitlist WHERE email_address
            alt Not on waitlist
                DB-->>API: 0 rows
                API-->>App: { status: "unknown" }
                App->>WWW: redirect /access-pending?reason=unknown
                WWW-->>User: "Access Denied" + link to /waitlist
            else On waitlist, not activated
                DB-->>API: waitlist row (activated_at = NULL)
                API-->>App: { status: "pending" }
                App->>WWW: redirect /access-pending
                WWW-->>User: "Access Pending — you'll receive an email when approved"
            else On waitlist, activated
                DB-->>API: waitlist row (activated_at set)
                API->>DB: BEGIN<br/>INSERT chef + pantry + grocery<br/>COMMIT
                API->>DB: INSERT chef_event (ACCOUNT_CREATED)
                API-->>App: { status: "ok" }
            end
        end

        App-->>User: render app shell
    end
```

## Key files

| File | Role |
|------|------|
| `app/www/app/(www)/waitlist/page.tsx` | Waitlist signup form — Turnstile, form fields, success state |
| `app/www/app/(www)/access-pending/page.tsx` | Shown when `status` is `pending` or `unknown` |
| `app/api/src/routers/waitlist.ts` | `waitlist.join` — Turnstile verify + DB insert (public DB user) |
| `app/api/src/webhooks/clerk.ts` | Clerk webhook handler — Svix verify + transactional chef provisioning |
| `app/api/src/routers/chef.ts` | `chef.provisionMe` — per-request fallback provisioning |
| `lib/db/src/chef.ts` | `ensureChefProvisioned()` — shared provisioning logic |
| `app/app/app/(shell)/layout.tsx` | Calls `provisionMe` on every protected page load; redirects on non-ok status |
| `app/admin/app/(admin)/page.tsx` | Waitlist table + "Activate" action |
| `app/api/src/routers/admin.ts` | `admin.activateWaitlist` — sets `activated_at` |

## Waitlist table columns

| Column | Notes |
|--------|-------|
| `email_address` | Unique constraint |
| `first_name`, `last_name` | From signup form |
| `note` | Optional — "anything you'd like us to know?" |
| `internal_note` | Admin-only notes field |
| `activated_at` | NULL = pending; timestamp = activated |
| `chef_id` | FK to `chef.id` — populated after provisioning |

## Known gaps / to-do

- **Waitlist confirmation email not implemented** — no email sent when a visitor submits the form
