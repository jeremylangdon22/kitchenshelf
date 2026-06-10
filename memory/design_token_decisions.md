---
name: Design token decisions
description: Record of every naming and grouping decision made during the CSS token refactor, with rationale
type: reference
---

# Design Token Decisions

Recorded during the CSS token refactor session (2026-05-02). Each entry captures the question, the options considered, and the decision made.

## Architecture

**Q: Should tokens use `--color-*` or a namespaced prefix?**
Decision: Use `--base-color-*` prefix for the default design tokens.
Rationale: Future-proofs the system for per-feature segmentation. A pantry section would define `--pantry-color-accent`, a shop section `--shop-color-accent`, etc. — all with structural parity to `--base-color-*`.

**Q: How do `--base-color-*` tokens integrate with Tailwind v4 utilities?**
Decision: Two-layer system.
- `--base-color-*` defined in `:root` — the canonical editable values, overridable per segment or media query
- `--color-*` defined in `@theme inline` as thin aliases: `--color-ink: var(--base-color-ink)`
- Tailwind utilities (`text-ink`, `bg-surface`, etc.) reference the `--color-*` aliases
- Overriding `--base-color-*` at any scope automatically propagates to all Tailwind utilities

---

## Zinc Text Shades

**Q: Collapse zinc-900 and zinc-800 to a single token?**
Usage: zinc-900 = headlines, active nav, form inputs, button labels; zinc-800 = body content (ingredient names, item names)
Decision: **Yes, collapse** → `--base-color-ink`
Rationale: No meaningful semantic difference — both are primary content text.

**Q: Does zinc-700 need a token?**
Usage: Only appears as a hover target (`hover:text-zinc-700`), never a resting state.
Decision: **No token** — handled via `hover:text-ink-secondary` or `hover:text-ink` at the usage site.

**zinc-600** → `--base-color-ink-secondary`
Usage: Section headers, category labels.

**zinc-500** → `--base-color-ink-muted`
Usage: Metadata, inactive nav, placeholder-adjacent text.

**zinc-400** → `--base-color-ink-subtle`
Usage: Placeholder attribute, empty states, secondary buttons.

**Q: Collapse zinc-300 and zinc-200 to a single token?**
Usage: zinc-300 = checked/strikethrough items, drag handle resting; zinc-200 = disabled drag handle only
Decision: **Yes, collapse** → `--base-color-ink-faint`
Rationale: Both are near-invisible text; no meaningful semantic distinction.

---

## Zinc Backgrounds

**zinc-50** → `--base-color-surface-subtle`
Usage: List item hover tint, active mobile nav background.

**zinc-100** → `--base-color-surface-raised`
Usage: Badge/tag backgrounds, active filter buttons, section headers.

**Q: Does zinc-200 background need a token?**
Usage: Only as hover target (`hover:bg-zinc-200`) on filter buttons.
Decision: **No token** — handled as `hover:bg-surface-raised` stepping up, or left as hover-only.

**zinc-900** → `--base-color-surface-inverse`
Usage: Primary dark buttons ("+New recipe", ingredient pills, active filters).

**Q: Does zinc-700 background need a token?**
Usage: Only as `hover:bg-zinc-700` on dark buttons.
Decision: **No token** — hover state of `surface-inverse`, no resting use.

(White page background → `--base-color-surface`)

---

## Zinc Borders and Rings

**zinc-100 (border + divide)** → `--base-color-line-subtle`
Usage: Row dividers between list items.

**zinc-200 (border)** → `--base-color-line`
Usage: Standard input borders, card/container borders.

**zinc-300 (border)** → `--base-color-line-strong`
Usage: Button borders, tab borders, checkbox borders.

**Q: Do zinc-400 and zinc-500 border shades need tokens?**
Usage: Both appear only as hover targets (`hover:border-zinc-400`, `hover:border-zinc-500`).
Decision: **No tokens** — hover-only states.

**zinc-700 (border)** → `--base-color-line-selected`
Usage: Selected pill border (`isSelected ? 'border-zinc-700' : 'border-zinc-200'`).

**zinc-900 (border)** → `--base-color-line-inverse`
Usage: Active nav indicator.

**zinc-900 (ring)** → `--base-color-ring`
Usage: Input focus rings across all form elements.

**Q: Does ring-zinc-400 need a separate token from line-subtle?**
Usage: `ring-1 ring-zinc-400 ring-offset-1 rounded-full` — pill button active indicator.
Decision: **Yes, keep separate** → `--base-color-ring-subtle`
Rationale: Semantically distinct from border dividers; may diverge in value later.

---

## Amber (Accent)

**amber-400** → No token
Usage: Only as hover target (star hover, "add to pantry" button hover).

**amber-500** → `--base-color-accent`
Usage: Filled star (stapled items), selected category header.

**Q: Should amber text tokens use `-text` or `-ink` suffix?**
Decision: Use `-ink` for parallelism with neutral ink tokens.
Rationale: "Ink" as a concept means text/foreground color. Using it consistently across all color families creates a clean taxonomy: `--base-color-ink` (neutral text), `--base-color-accent-ink` (accent text), `--base-color-danger-ink` (error text), etc.

**amber-600** → `--base-color-accent-ink`
Usage: Chef-owned item names, duplicate warning inline text.

**Q: Collapse amber-700 and amber-800, or keep distinct?**
Usage: amber-700 = PDF upload label (interactive); amber-800 = warning alert body text
Decision: **Keep distinct**

**amber-700** → `--base-color-accent-ink-strong`
**amber-800** → `--base-color-accent-ink-heavy`

**amber-900** → hover target only, no token
Usage: Warning link hover state.

**amber-100** → `--base-color-accent-surface`
Usage: Warning alert box background, active filter button background.

**amber-200** → `--base-color-accent-line`
Usage: Warning alert box border.

---

## Red (Danger)

**Q: Should red-500 and red-600 be distinct tokens?**
Usage: red-500 = delete buttons, out-of-stock indicator; red-600 = form validation errors, page error messages
Decision: **Collapse to one token** → `--base-color-danger-ink`
Rationale: No meaningful semantic distinction — the shade difference looks like coding drift, not intentional design. Hover-only shades (red-400, red-700, red-800) get no tokens.

---

## Blue (Imported content)

**Q: One or two blue tokens?**
Usage: blue-400 = imported ingredient metadata (quantities, modifiers); blue-600 = imported recipe body text, ingredient link hover
Decision: **Two tokens** — semantic distinction is real (metadata vs. body content)
- `--base-color-imported-ink` → blue-600
- `--base-color-imported-ink-subtle` → blue-400

## Green/Emerald (Success)

**Q: One or two success tokens?**
Usage: bg-green-600 = "Ready to publish" button; text-emerald-500 = grocery list checkmark
Decision: **One token** → `--base-color-success` → green-600
Rationale: Only 2 uses, both mean "positive state." green vs. emerald difference is drift, not intent. Standardize on green-600 (better contrast). `bg-success` and `text-success` both work from one token.

---

## Mobile darkening

**Q: What breakpoint for the mobile darkening media query?**
Options: 640px (sm — phones only) vs 768px (md — phones + tablets in portrait)
Decision: **768px**
Rationale: Tablets in portrait are close enough to phone ergonomics (held at arm's length, outdoor conditions) that they benefit from the same contrast boost.

Tokens shifted two shades darker at ≤768px:
- `--base-color-ink-muted`: zinc-500 → zinc-700
- `--base-color-ink-subtle`: zinc-400 → zinc-600
- `--base-color-ink-faint`: zinc-300 → zinc-500
- `--base-color-line-subtle`: zinc-100 → zinc-300
- `--base-color-line`: zinc-200 → zinc-400
