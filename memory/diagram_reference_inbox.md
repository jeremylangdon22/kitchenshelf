---
title: Reference Inbox
updated: 2026-05-16
---

# Reference Inbox

A reference is a saved URL (or PDF) that a chef wants to cook from later. References can arrive via email or be added manually in the app. Photos can be extracted from the URL (og:image) or from an attached PDF and stored in Cloudinary. From the inbox, a chef can import a reference into a recipe — photos are promoted to recipe_photo at that point.

```mermaid
sequenceDiagram
    participant Chef as Chef
    participant Email as Email client
    participant Lambda as inbound-email Lambda
    participant App as app (Next.js)
    participant API as api (tRPC)
    participant Origin as Recipe website
    participant Cloudinary as Cloudinary
    participant DB as Postgres

    %% ── Path 1: email ingest ─────────────────────────────────────────────────
    Note over Chef,Lambda: Path 1 — email a URL to save@recipes.gourmise.net
    Chef->>Email: forward recipe email to save@recipes.gourmise.net
    Email->>Lambda: SES → S3 → SNS → Lambda (see diagram_email_ingest.md)
    Lambda->>Origin: fetch page title (og:title → <title> → slug fallback)
    Lambda->>DB: INSERT reference (external_uid, chef_id, url, title)
    Lambda->>Email: confirmation email with title, URL, ref UID

    %% ── Path 2: manual add ───────────────────────────────────────────────────
    Note over Chef,API: Path 2 — add manually in app
    Chef->>App: click "+ Add reference", paste URL
    App->>App: onBlur URL field
    App->>API: reference.fetchTitle({ url })
    API->>Origin: fetch page (og:title → <title> → slug fallback)
    Note over API: if cf-ray header → fall back to slug
    Origin-->>API: HTML
    API-->>App: { title }
    App->>App: auto-fill title field
    Chef->>App: confirm/edit title, click Save
    App->>API: reference.create({ url, title })
    API->>DB: INSERT reference (external_uid, chef_id, url, title)
    API-->>App: { externalUid }
    App->>API: reference.list (refetch)
    API-->>App: updated list

    %% ── Inbox management ─────────────────────────────────────────────────────
    Note over Chef,DB: Inbox actions
    Chef->>App: click Edit on a reference
    App->>App: show inline edit form (title + PDF upload)

    opt Chef uploads a PDF (for Cloudflare-blocked sites)
        Chef->>App: select PDF file
        App->>App: FileReader → base64
        App->>API: reference.attachPdf({ externalUid, pdfFilename, pdfBase64 })
        API->>DB: UPDATE reference SET pdf_data, pdf_filename, pdf_added_at
        API-->>App: { success: true }
    end

    opt Chef edits title
        Chef->>App: type new title, click Save
        App->>API: reference.update({ externalUid, title })
        API->>DB: UPDATE reference SET title
        API-->>App: { success: true }
    end

    opt Chef marks done
        Chef->>App: click "Done"
        App->>API: reference.setActioned({ externalUid, actioned: true })
        API->>DB: UPDATE reference SET actioned_at = NOW()
        Note over App: row shown with strikethrough + dimmed
    end

    opt Chef extracts photos from URL
        Chef->>App: click "Extract photos" (URL section)
        App->>API: reference.extractPhotosFromUrl({ externalUid })
        API->>Origin: fetch page HTML
        API->>API: parse og:image URL + scrape credit (figcaption/data-credit)
        API->>Origin: fetch image (≥50KB check)
        API->>Cloudinary: upload image
        API->>DB: INSERT asset (url, mime_type, source_type='url', source_url, credit)
        API->>DB: INSERT reference_photo (reference_id, asset_id, is_primary, position)
        API-->>App: { photo: { url } }
        App->>API: reference.list (refetch)
    end

    opt Chef extracts photos from PDF
        Chef->>App: click "Extract photos" (PDF section)
        App->>API: reference.extractPhotosFromPdf({ externalUid })
        API->>DB: SELECT pdf_data, url, pdf_filename FROM reference
        API->>API: scan PDF binary for JPEG markers (≥50KB each)
        loop each qualifying JPEG
            API->>Cloudinary: upload image
            API->>DB: INSERT asset (source_type='pdf', source_url, source_pdf_name)
            API->>DB: INSERT reference_photo
        end
        API-->>App: { photos[] }
        App->>API: reference.list (refetch)
    end

    opt Chef deletes a photo
        Chef->>App: click ✕ on a photo thumbnail
        App->>API: reference.removePhoto({ photoId })
        API->>DB: DELETE reference_photo
        API->>DB: DELETE asset (if not referenced by recipe_photo — FK blocks otherwise)
        API->>Cloudinary: destroy image (only if asset deleted)
        API-->>App: { success: true }
    end

    opt Chef imports into a recipe
        Chef->>App: navigate to recipe, click "Import reference"
        App->>API: recipe.importFromReference(recipeExternalUid, referenceExternalUid)
        Note over API: promotes reference_photo rows to recipe_photo
        Note over API: see diagram_recipe_import.md for ingredient/step detail
        API-->>App: { ingredientIds[], stepIds[] }
        App->>App: show imported lines highlighted in blue
    end
```

## Reference row states

| State | How | Visual |
|-------|-----|--------|
| Unactioned | Default | Full opacity, title linked |
| Actioned | Click "Done" (`actioned_at` set) | Dimmed, title struck through |
| Has PDF | `attachPdf` called | "PDF" badge shown |
| Has photos | Extract photos called | Thumbnail shown in list and edit view |

## Key files

| File | Role |
|------|------|
| `app/app/app/(shell)/references/page.tsx` | Reference inbox UI |
| `app/api/src/routers/reference.ts` | All reference mutations |
| `app/api/src/lib/cloudinary.ts` | Cloudinary upload/delete helpers |
| `job/inbound-email/src/handler.ts` | Email path — URL extraction + reference insert |

## Notes

- List is ordered: unactioned first (by `created_at DESC`), then actioned
- Title fetch uses `og:title` → `<title>` → URL slug fallback — same logic in both email handler and API router
- PDF is stored as a bytea column (`pdf_data`) directly in Postgres — no S3
- Cloudflare-blocked sites return a `cf-ray` header; the API falls back to a slug title rather than storing a Cloudflare challenge page title
- `actioned_at` can be unset ("Unmark") — references are never auto-deleted
- Photos accumulate on repeated extraction — no deduplication; delete individually via ✕ button
- Asset deletion is guarded by FK constraints on both `reference_photo` and `recipe_photo` — attempting `DELETE FROM asset` while either table references it will fail; the app catches and skips silently
- Cloudinary folder: `{env}/recipe-photo/` where env = local/staging/prod
