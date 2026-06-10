# References — Product Requirements

References are **read-only reference material** — not user-owned recipes.

---

## Saving a Reference

- Via URL: web page is scraped and snapshotted (full content + screenshot stored)
- Via upload: PDF, image, or document uploaded and stored (including handwritten recipe card photos)
- Via email: chef emails a photo or URL to `save@recipes.gourmise.net` from a registered submission email address — saved automatically to their reference inbox
- Via feed post: a follower saves a recipe from a feed post as a reference — content copied at save time, `post_id` preserved; reference remains accessible even after the post expires
- Snapshots are durable — content preserved even if the original reference goes offline

---

## Reference Inbox (Save for Later)

- References can be saved without immediately acting on them
- `actioned_at` timestamp tracks whether a reference has been incorporated into a recipe (or explicitly dismissed)
- References library is filterable by: All / Not yet actioned / Actioned
- A reference can contribute to multiple chef recipes — `actioned_at` is set on first use

---

## Usage

- Source recipes are loosely referenced in your own recipes (e.g. mentioned in notes)
- No formal structured link between a source recipe and your recipe
- Source recipes can be used as **merge sources** (see `PRD_merging.md`)

---

## PDF Viewing

When a reference has an attached PDF, the PDF badge on the reference list is a clickable link that opens the PDF in a new browser tab. The PDF is served via a Next.js route handler at `/api/reference/[uid]/pdf`, which authenticates via Clerk and streams the binary from the `reference.pdf_data` column.

---

## Photos

Each reference can have one or more photos attached, sourced from:
- **URL extraction**: `og:image` scraped from the reference page URL and uploaded to Cloudinary; photographer/stylist credit scraped from page HTML (figcaption, data-credit, etc.) and stored with the asset
- **PDF extraction**: JPEG images scanned from the PDF binary (≥50KB to filter thumbnails) and uploaded to Cloudinary

Photos are stored in the `reference_photo` join table (linking `reference` → `asset`). Assets store provenance: `source_type` (url/pdf/upload/email), `source_url` (the page they came from), `source_pdf_name`, and `credit`. Photos accumulate — each "Extract photos" press appends rather than replaces. Photos can be deleted individually; the underlying asset is removed from Cloudinary only if no `recipe_photo` row also references it.

When a reference is imported into a recipe, its photos are promoted to `recipe_photo` rows.

---

## Non-editable

References cannot be edited in-app — they are reference artifacts only.

---

## Search

- References library is keyword-searchable across: title, URL, and parsed content (ingredients and steps)
- Simple keyword search, no facets needed
- Filter by actioned status (see Reference Inbox above)

---

## Email Reference Submission

Chefs can submit references via email:
- Send a photo, PDF, or URL to `save@recipes.gourmise.net` (staging: `save@recipes-staging.gourmise.net`) from any registered submission email address
- AWS SES receives the email → triggers `job/inbound-email` Lambda
- Lambda looks up the sender address against registered `chef_submission_email` records
- **Match** → attachment or URL body saved as a reference, lands in chef's unactioned reference inbox
- **No match** → email dropped silently
- Submission email addresses managed on chef profile — a chef can register multiple addresses (personal email, family member's phone, etc.)
- Chef's primary Clerk email address is auto-registered as a submission address on account creation
