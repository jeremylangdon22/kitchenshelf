---
title: Recipe Import Pipeline
updated: 2026-05-24
---

# Recipe Import Pipeline

When a chef chooses to import a reference into a recipe, the API fetches the source (URL or stored PDF), runs it through the `lib/ingest` extraction pipeline to pull out ingredient lines and steps, then parses each ingredient line into structured fields (count, quantity, unit, food item, modifier, variant_text). A `recipe_reference` row is always inserted to link the recipe back to its source (regardless of whether extraction produced content). The results are inserted into the DB and shown highlighted in blue for the chef to review and accept or discard.

```mermaid
sequenceDiagram
    participant Chef as Chef (browser)
    participant App as app (Next.js)
    participant API as api (Fastify/tRPC)
    participant Ingest as lib/ingest
    participant Origin as Recipe website
    participant DB as Postgres

    Chef->>App: click "Import from reference"
    App->>API: recipe.importFromReference(recipeExternalUid, referenceExternalUid)

    API->>DB: SELECT recipe WHERE external_uid + chef_id
    DB-->>API: recipe { id, title }

    API->>DB: SELECT reference WHERE external_uid + chef_id
    DB-->>API: reference { id, url, title, pdf_data }

    alt reference has PDF
        API->>Ingest: extractFromPdf(pdf_data)
        Note over Ingest: Strategy 1: numbered-step anchor<br/>Strategy 2: heading-bounded sections<br/>Strategy 3: quantity-prefix lines<br/>Strategy 4: fallback (all lines)
        Ingest-->>API: { ingredients[], steps[] }
    else reference has URL
        API->>Origin: GET url (User-Agent: Gourmise/1.0)
        Origin-->>API: HTML (or Cloudflare challenge)
        Note over API: If cf-ray header present → bail out, return empty
        API->>Ingest: extractFromHtml(html)
        Note over Ingest: Same 4-strategy pipeline as PDF
        Ingest-->>API: { ingredients[], steps[] }
    end

    Note over API: If recipe title empty and reference has title → auto-fill title

    API->>DB: SELECT units, food_items, item_part (parallel)
    DB-->>API: units[], foodItems[], parts[]

    loop each ingredient line
        API->>Ingest: parseIngredientLine(line, unitNameToId, foodItems, parts)
        Note over Ingest: Extracts: count, quantity, unit, modifier, variantText<br/>Resolves food item: part lookup → precise → loose → no-qty → catchall
        Ingest-->>API: ParsedIngredient { kind, foodItemId, count, quantity, … }
        API->>DB: INSERT recipe_ingredient (reference_line = original text)
    end

    loop each step line
        API->>DB: INSERT recipe_step
    end

    API->>DB: INSERT recipe_reference (recipe_id, reference_id) ON CONFLICT DO NOTHING
    Note over API: Always inserted — even if extraction returned no content

    API-->>App: { ingredientIds[], ingredientLines[], stepIds[] }
    App-->>Chef: show imported lines for review

    opt Chef discards unwanted lines
        Chef->>App: deselect lines
        App->>API: recipe.clearImportedLines(ingredientIds[], stepIds[])
        API->>DB: DELETE recipe_ingredient / recipe_step
        API-->>App: { success: true }
    end
```

## Key files

| File | Role |
|------|------|
| `app/api/src/routers/recipe.ts` | `importFromReference` procedure — orchestrates the full pipeline |
| `lib/ingest/src/extract/pdf.ts` | PDF text extraction — y-sort line assembly, two-column detection, 4 strategies |
| `lib/ingest/src/extract/html.ts` | HTML extraction, 4 strategies |
| `lib/ingest/src/parse/ingredient-parser.ts` | Ingredient line parser — structured or text fallback |
| `lib/ingest/src/extract/utils.ts` | `cleanLines` and `joinContinuations` — merges PDF-wrapped lines (unclosed parens, bare measurements, dangling connectors, mid-word wraps, range quantities) |

## PDF line assembly (`lib/ingest/src/extract/pdf.ts`)

Before the 4-strategy pipeline runs, raw pdfjs `TextContent` items are assembled into readable lines per page:

- **Y-sort (single-column pages):** items are sorted top-to-bottom by y-coordinate (then left-to-right within the same y-band). This restores visual reading order when the PDF content stream emits sections out of sequence (e.g. a NOTES block emitted before a step continuation that appears visually above it).
- **Column detection (two-column pages):** `detectColumnSplit` scans x-start gaps in the middle 30–70% of the page x-range. If a gap ≥ 15pt is found where both sides have ≥ 15% of page items, the page is treated as two-column. Two-column pages use stream order (not y-sort) to prevent left/right content from interleaving.
- **Step-number merging:** bare digit lines (e.g. `"1"`) are merged with the adjacent prose line. Both orderings are handled — digit-before-prose (stream order) and prose-before-digit (y-sort artifact when the step number baseline sits a few points below the text baseline).

## Extraction strategies (PDF and HTML)

1. **Numbered-step anchor** — finds `1. 2. 3.` sequence; everything before step 1 = ingredient zone (uses last `Ingredients:` heading to tighten the zone)
2. **Heading-bounded** — finds `Ingredients` / `Directions` headings; skips adjacent TOC pairs; appends ingredient spillover from the post-step zone for two-column PDFs where the ingredient list continues on a later page
3. **Quantity-prefix** — collects lines starting with a number or unicode fraction; no structural anchor needed
4. **Fallback** — returns all non-noise lines with no steps

## Ingredient parsing outcomes

All lines produce `kind: 'ingredient'` — there is no `kind: 'text'` from the import pipeline.

- **Precise match** — name IS essentially the item (exact or simple plural) → `variantText: null`
- **Loose match** — item words all appear in name but name has more content → `variantText` populated with canonical casing (e.g. "Crushed Tomatoes", "Pinch of freshly grated Nutmeg")
- **No-quantity match** — no number extracted but item found → `kind: 'ingredient'` with full line as `variantText`
- **Catchall** — no catalog match at all → `itemId` = seeded "Other" item; parsed quantity/unit preserved; `variantText` = capitalized name portion (or full line if no structure)
- `reference_line` is always stored so the chef can see the original text alongside the parsed result

## Ingredient matching rules

- Comparisons normalize to lowercase with hyphens mapped to spaces ("red-pepper" = "red pepper")
- `variantText` casing: matched item words use canonical name's exact case and punctuation; surrounding words get first-letter capitalisation only
- Modifier extraction: for compound measurements (`1 14-oz can …`), the container word ("can", "jar", etc.) is captured as `modifier`; simple size words ("large", "medium") stay in the name and flow into `variantText`

## Known limitations / future work

- Cloudflare-protected sites silently return empty (no user-facing message)
- Email attachments and PDFs are not yet handled by the inbound-email handler (body URL extraction only)
