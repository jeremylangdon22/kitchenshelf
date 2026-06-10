---
title: Inbound Email Ingest
updated: 2026-04-15
---

# Inbound Email Ingest

A chef forwards a recipe email to `save@recipes.gourmise.net`. Cloudflare DNS routes it to SES, which stores the raw email in S3 and triggers a Lambda via SNS. The Lambda parses the email, looks up the chef, extracts any URLs, fetches their page titles, saves them as references in the DB, and sends a confirmation back to the sender. Unknown senders receive a bounce explaining the unrecognized address.

## Key files

| File | Role |
|------|------|
| `job/inbound-email/src/index.ts` | Lambda handler, S3 fetch, MIME parse |
| `job/inbound-email/src/handler.ts` | Chef lookup, URL extraction, confirmation/bounce emails |
| `infra/email_ingest.tf` | SES receipt rule, S3 bucket, SNS topic, Lambda |
| `infra/cloudflare.tf` | MX record for `recipes.gourmise.net` → SES |

```mermaid
sequenceDiagram
    actor Sender
    participant CF as Cloudflare DNS
    participant SES as AWS SES
    participant S3 as S3<br/>(gourmise-inbound-email-prod)
    participant SNS as SNS<br/>(gourmise-inbound-email-prod)
    participant λ as Lambda<br/>(gourmise-inbound-email-prod)
    participant SSM as AWS SSM
    participant DB as Postgres
    participant Web as Recipe Website

    Sender->>CF: Email to save@recipes.gourmise.net
    CF-->>SES: MX → inbound-smtp.us-west-2.amazonaws.com
    SES->>S3: Store raw email
    SES->>SNS: Notify (bucketName + objectKey)
    SNS->>λ: Invoke

    λ->>SSM: GetParameter(DATABASE_URL)
    SSM-->>λ: DATABASE_URL

    λ->>S3: GetObject(bucketName, objectKey)
    S3-->>λ: Raw email (MIME)
    λ->>λ: Parse MIME (mailparser)

    λ->>DB: SELECT id FROM chef WHERE email_address = sender
    alt Sender not recognized
        DB-->>λ: 0 rows
        λ->>SES: SendEmail — bounce to sender<br/>("We didn't recognize your email address"<br/>+ original body)
        SES-->>Sender: Bounce email
    else Sender recognized
        DB-->>λ: chef.id
        λ->>λ: Extract URLs from body
        loop Each URL
            λ->>Web: Fetch page (og:title / <title>)
            Web-->>λ: HTML
            λ->>DB: INSERT INTO reference (external_uid, chef_id, url, title)
        end
        λ->>SES: SendEmail — confirmation to sender<br/>("Saved to your Gourmise inbox"<br/>+ titles, URLs, ref UIDs)
        SES-->>Sender: Confirmation email
    end
```

## Known limitations (to-do)
- Only URL-based references supported — PDF/image attachments are a no-op
