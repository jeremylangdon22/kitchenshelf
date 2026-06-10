# lib/ingest — recipe import

## Ingredient parser — comma-suffix rule

Text after the first comma in an ingredient line is preserved in `variantText`, not dropped:

- **With quantity + matched item** (5a/5c/5d): comma suffix is appended to variantText. Examples: `"1 large egg, lightly beaten"` → variantText `"Large egg, lightly beaten"`; `"1 lb chicken breasts, about 3-4"` → variantText `"Chicken Breasts, about 3-4"` (precise match includes item name so display isn't just the prep word); `"1/2 c. extra-virgin olive oil, divided"` → variantText `"Extra Virgin Olive Oil, divided"`.
- **No quantity / matched item**: `s.trim()` (full text including comma) is used as the variantText basis, so parens and commas are preserved naturally. Example: `"All-purpose flour, for dusting"` → variantText `"All Purpose Flour, for dusting"`.
- **No match (catchall)**: `s.trim()` (full remaining text) goes to variantText directly. Example: `"2/3 cup powdered sugar66g, for the shortbread, plus more for dusting"` → variantText `"Powdered sugar66g, for the shortbread, plus more for dusting"`.

The `note` field is set by the parser when the ingredient line contains a parenthetical annotation:

- **Paths 5a/5c/5d** (part, precise, loose match — all with quantity): the first parenthetical is stripped from the name for item matching, then returned as `note` with parens preserved. Example: `"1 bunch parsley (about 2 cups when chopped)"` → `note: "(about 2 cups when chopped)"`. Only the first parenthetical is captured; subsequent ones flow through to `variantText` via `commaNote`.
- **Paths 5e/5f and no-quantity paths**: `s.trim()` (which still contains the parenthetical) is used as the `variantText` basis, so the paren content is already visible there — `note` stays `null` to avoid duplication.
- **Compound/parenthetical measurement inputs** (e.g. `"1 (3.5-oz.) jar capers"`): the parenthetical is consumed as quantity/unit in step 2b, never reaches step 4, so `note` is `null`.

## Test layers

PDF/HTML extraction is a core value prop — keep it bulletproof with three layers of tests:

**1. Ingredient line parsing** (unit) — already partially exists in `app/api/src/lib/ingredient-parser.test.ts`
- Input: raw ingredient string → assert on structured output (count, quantity, unit, modifier, food item, preparation, note)

**2. Extraction** (unit) — `app/api/src/routers/recipe.test.ts` (to be created)
- Input: real PDF or HTML fixture file → assert the right raw strings come back
- Fixtures: `lib/ingest/test/fixtures/reference/pdf/` and `lib/ingest/test/fixtures/reference/html/`
- Assertions: subset match (these lines are present) rather than exact, so harmless output changes don't break tests
- Curate fixtures as successes and failures are encountered — commit PDFs/HTMLs directly to the repo

**3. End-to-end** (integration) — `test/integration/src/recipe-import.test.ts` (to be created)
- Input: PDF or HTML fixture → assert on final structured recipe (ingredients with resolved food item IDs, steps)
- Requires real DB (food items must be seeded) — same setup as existing integration tests
- Builds confidence that the full pipeline (extract → parse → resolve) works together
