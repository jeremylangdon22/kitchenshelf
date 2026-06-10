---
title: Auth Flow & Chef Provisioning
updated: 2026-04-18
---

# Auth Flow & Chef Provisioning

Two separate paths: the Clerk webhook (fires once on signup) and the per-request provisioning check (fires on every app page load). Both can create a chef row — the webhook is the happy path; `provisionMe` is the fallback.

```mermaid
sequenceDiagram
    participant Chef as Chef (browser)
    participant Clerk as Clerk (OAuth)
    participant App as app (Next.js)
    participant API as api (Fastify/tRPC)
    participant DB as Postgres
    participant WWW as www (Next.js)

    %% ── Sign-up ────────────────────────────────────────────────────────────────
    Note over Chef,Clerk: Sign-up (invite-only — Gmail OAuth only)
    Chef->>Clerk: sign in with Google
    Clerk-->>Chef: OAuth flow (allowlist enforced in Clerk dashboard)
    Note over Clerk: Clerk allowlist blocks emails not on the list

    Clerk->>API: POST /webhooks/clerk (user.created event, signed with svix)
    API->>API: verify svix signature
    API->>DB: INSERT chef + pantry + grocery + chef_setting defaults (transaction)
    Note over DB: Idempotent — skips if chef already exists
    API->>DB: logChefEvent(ACCOUNT_CREATED)
    API-->>Clerk: 200 OK

    %% ── Login / logout events ──────────────────────────────────────────────────
    Note over Clerk,API: session.created / session.ended webhooks
    Clerk->>API: POST /webhooks/clerk (session.created or session.ended)
    API->>API: verify svix signature
    API->>DB: SELECT chef WHERE external_clerk_uid = user_id
    alt chef found
        API->>DB: logChefEvent(LOGGED_IN or LOGGED_OUT)
    end
    API-->>Clerk: 200 OK

    %% ── Per-request provisioning check ────────────────────────────────────────
    Note over Chef,App: Every protected page load
    Chef->>App: navigate to app.gourmise.net/*
    App->>Clerk: auth() — verify session token
    Clerk-->>App: { userId } or null
    Note over App: if no userId → redirect to /

    App->>API: chef.provisionMe(email, firstName, lastName)
    Note over API: userProcedure — requires valid Clerk session,<br/>does NOT require chef row to exist yet

    API->>DB: SELECT chef WHERE external_clerk_uid = userId
    alt chef already exists
        DB-->>API: chef row found
        API-->>App: { status: "ok" }
    else chef not found — check waitlist
        API->>DB: SELECT waitlist WHERE email_address = email
        alt not on waitlist
            DB-->>API: no row
            API-->>App: { status: "unknown" }
            App->>WWW: redirect /access-pending?reason=unknown
        else on waitlist but not activated
            DB-->>API: row with activated_at = null
            API-->>App: { status: "pending" }
            App->>WWW: redirect /access-pending
        else on waitlist and activated
            DB-->>API: row with activated_at set
            API->>DB: INSERT chef + pantry + grocery (transaction)
            API->>DB: logChefEvent(ACCOUNT_CREATED)
            API-->>App: { status: "ok" }
        end
    end

    App->>App: render CoreShell + page

    %% ── Per-request context ────────────────────────────────────────────────────
    Note over Chef,API: Every tRPC call (protectedProcedure)
    Chef->>API: tRPC call (Bearer token)
    API->>Clerk: verify JWT
    Clerk-->>API: { userId }
    API->>DB: SELECT chef WHERE external_clerk_uid = userId AND is_deleted = FALSE
    DB-->>API: chef row (or null)
    Note over API: if chef null → UNAUTHORIZED<br/>if chef.isAdmin false + adminProcedure → FORBIDDEN
    API-->>Chef: response
```

## Key files

| File | Role |
|------|------|
| `app/api/src/webhooks/clerk.ts` | Handles `user.created` webhook from Clerk; primary chef provisioning path |
| `lib/db/src/chef.ts` | `ensureChefProvisioned` — waitlist-gated fallback provisioning |
| `app/api/src/trpc.ts` | `createTRPCContext`, `protectedProcedure`, `adminProcedure` |
| `app/api/src/routers/chef.ts` | `provisionMe` mutation — called on every protected page load |
| `app/app/app/(shell)/layout.tsx` | Server component that calls `provisionMe` and gates page render |

## Procedure tiers

| Procedure | Requires |
|-----------|----------|
| `publicProcedure` | Nothing |
| `userProcedure` | Valid Clerk session (`userId`) |
| `protectedProcedure` | Valid Clerk session + chef row in DB |
| `adminProcedure` | Valid Clerk session + chef row + `is_admin = TRUE` |

## Known limitations / design notes

- Clerk allowlist is the primary invite gate — only emails added to the Clerk allowlist can complete OAuth
- The webhook and `provisionMe` can both create a chef row; `INSERT` is idempotent in both paths
- Webhook delivery is not guaranteed — `provisionMe` exists as a reliable fallback that fires on every page load
- `is_deleted` chefs are excluded from context lookup — soft delete effectively revokes access
