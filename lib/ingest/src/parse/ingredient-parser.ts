// ---------------------------------------------------------------------------
// Ingredient line parser
// ---------------------------------------------------------------------------

export const UNIT_ALIASES: Record<string, string> = {
  'tsp': 'tsp', 'teaspoon': 'tsp', 'teaspoons': 'tsp',
  'tbsp': 'tbsp', 'tbl': 'tbsp', 'tbs': 'tbsp', 'tablespoon': 'tbsp', 'tablespoons': 'tbsp',
  'c': 'cup', 'cup': 'cup', 'cups': 'cup',
  'oz': 'oz', 'ounce': 'oz', 'ounces': 'oz',
  'fl oz': 'fl oz', 'fl': 'fl oz',  // two-word form tried first; single 'fl' is fallback
  'lb': 'lb', 'lbs': 'lb', 'pound': 'lb', 'pounds': 'lb',
  'g': 'g', 'gram': 'g', 'grams': 'g',
  'kg': 'kg', 'kilogram': 'kg', 'kilograms': 'kg',
  'ml': 'ml', 'milliliter': 'ml', 'milliliters': 'ml',
  'l': 'L', 'liter': 'L', 'liters': 'L',
  'clove': 'clove', 'cloves': 'clove',
  'whole': 'whole',
  'bunch': 'bunch', 'bunches': 'bunch',
  'handful': 'handful', 'handfuls': 'handful',
  'sprig': 'sprig', 'sprigs': 'sprig',
  'stalk': 'stalk', 'stalks': 'stalk',
  'slice': 'slice', 'slices': 'slice',
  'piece': 'piece', 'pieces': 'piece',
  'package': 'package', 'packages': 'package', 'pkg': 'package',
}

// Packaging/container words and size descriptors — captured as modifier, not unit.

const UNICODE_FRACTIONS: Record<string, string> = {
  '½': '1/2', '¼': '1/4', '¾': '3/4',
  '⅓': '1/3', '⅔': '2/3',
  '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8',
}

function formatVariantText(text: string, itemName: string): string {
  if (!text) return text
  const itemWords = itemName.split(/\s+/)
  // Build a capturing regex that matches the item name as a phrase, allowing
  // an optional plural suffix on each word (e.g. "Onion" matches "onions").
  const pattern = itemWords
    .map(w => `(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:e?s)?)`)
    .join('[\\s-]+')
  const re = new RegExp(`\\b${pattern}\\b`, 'gi')
  const replaced = text.replace(re, (...args) => {
    const groups = args.slice(1, itemWords.length + 1) as string[]
    return groups.map((g, i) => itemWords[i] + g.slice(itemWords[i].length)).join(' ')
  })
  return replaced.charAt(0).toUpperCase() + replaced.slice(1)
}

function normalizeForParsing(s: string): string {
  for (const [uni, ascii] of Object.entries(UNICODE_FRACTIONS)) {
    s = s.replace(new RegExp(uni, 'g'), ` ${ascii}`)
  }
  // Insert space after a period that is directly glued to the next word
  // e.g. "oz.can" → "oz. can", so unit and container are separate tokens
  s = s.replace(/\.([a-zA-Z])/g, '. $1')
  return s.replace(/\s+/g, ' ').trim()
}

function parseNumber(s: string): number {
  s = s.trim()
  const mixed = s.match(/^(\d+)\s+(\d+)\/(\d+)$/)
  if (mixed) return parseInt(mixed[1]) + parseInt(mixed[2]) / parseInt(mixed[3])
  const frac = s.match(/^(\d+)\/(\d+)$/)
  if (frac) return parseInt(frac[1]) / parseInt(frac[2])
  return parseFloat(s)
}

// Derived-product words: when one of these follows a single-word food item in the
// parsed name, the name is a DERIVED product (e.g. "lemon zest", "lemon juice"),
// not the base ingredient itself.
const DERIVED_PRODUCT_WORDS = new Set(['zest', 'juice', 'rind', 'peel', 'extract', 'puree', 'paste'])

// NFD decomposes é → e + combining acute; stripping \u0300-\u036f removes the combining marks, leaving base letters intact.
const deAccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

// Two words match if they are identical or one is a simple plural of the other.
function wordMatchesWithPlural(fiWord: string, nameWord: string): boolean {
  if (fiWord === nameWord) return true
  // fi is plural of nameWord (e.g. "eggs" ↔ "egg")
  if (fiWord.startsWith(nameWord) && /^e?s?$/.test(fiWord.slice(nameWord.length))) return true
  // nameWord is plural of fi (e.g. "onions" ↔ "onion")
  if (nameWord.startsWith(fiWord) && /^e?s?$/.test(nameWord.slice(fiWord.length))) return true
  return false
}

// Loose match: used to detect whether the remaining text contains a food item
// (e.g. when deciding whether "9 eggs" has a food item so we don't fall back to text).
// Intentionally permissive — fi name anywhere in the remaining string counts.
export function itemMatches(fiLower: string, nameLower: string): boolean {
  // Normalize hyphens to spaces so "red-pepper" matches "red pepper"
  const fi = deAccent(fiLower.replace(/-/g, ' '))
  const name = deAccent(nameLower.replace(/-/g, ' '))
  if (name === fi) return true
  // Allow food item to be a simple plural/suffix variant of the parsed name
  // e.g. "egg" matches "eggs (lightly beaten)"
  if (fi.startsWith(name)) {
    const suffix = fi.slice(name.length)
    if (/^e?s?$/.test(suffix)) return true
  }
  // Allow parsed name to be a simple plural of the food item
  // e.g. "lemons" matches "Lemon"
  if (name.startsWith(fi)) {
    const suffix = name.slice(fi.length)
    if (/^e?s?$/.test(suffix)) return true
  }
  // Word-set match: all words of the food item appear (as whole words, with plural
  // tolerance) anywhere in the parsed name — order doesn't matter.
  // e.g. "Diced Tomatoes" matches "diced San Marzano tomatoes"
  // e.g. "Onion" matches "yellow onions"
  const nameWords = name.split(/\s+/).map(w => w.replace(/[^a-z]/g, '')).filter(Boolean)
  const fiWords = fi.split(/\s+/).map(w => w.replace(/[^a-z]/g, '')).filter(Boolean)
  if (fiWords.every(fiW => nameWords.some(nameW => wordMatchesWithPlural(fiW, nameW)))) {
    // For single-word food items, don't match when a derived-product word appears
    // alongside (e.g. "lemon zest" should not match "Lemon" — zest is a derived part)
    if (fiWords.length === 1 && nameWords.some(w => DERIVED_PRODUCT_WORDS.has(w))) return false
    return true
  }
  return false
}

// Precise match: used in step 5 when deciding whether to link a food item.
// Only matches when the parsed name IS essentially the food item — exact or
// simple plural/singular. Never matches when the name has more content than
// the food item (e.g. "crushed tomatoes" does NOT match "Tomatoes") because
// that would silently drop information the user needs to fix manually.
export function itemMatchesPrecise(fiLower: string, nameLower: string): boolean {
  // Normalize hyphens to spaces so "red-pepper flakes" matches "red pepper flakes"
  const fi = deAccent(fiLower.replace(/-/g, ' '))
  const name = deAccent(nameLower.replace(/-/g, ' '))
  if (name === fi) return true
  // fi is a simple plural of name: "egg" → "eggs", "tomato" → "tomatoes"
  if (fi.startsWith(name)) {
    const suffix = fi.slice(name.length)
    if (/^e?s?$/.test(suffix)) return true
  }
  // name is a simple plural of fi: "eggs" → "egg", "onions" → "onion"
  if (name.startsWith(fi)) {
    const suffix = name.slice(fi.length)
    if (/^e?s?$/.test(suffix)) return true
  }
  return false
}

export type ParsedIngredient =
  { kind: 'ingredient'; name: ''; itemId: number; count: number | null; quantity: number | null; unitId: number | null; modifier: string | null; variantText: string | null; note: string | null }

export type ItemPart = { name: string; itemId: number; ingredientSingularName: string | null }

export function parseIngredientLine(
  line: string,
  unitNameToId: Map<string, number>,
  items: Array<{ id: number; name: string }>,
  parts: ItemPart[],
  catchallItemId: number,
): ParsedIngredient {
  const fallback = (): ParsedIngredient =>
    ({ kind: 'ingredient', name: '', itemId: catchallItemId, count: null, quantity: null, unitId: null, modifier: null, variantText: line.charAt(0).toUpperCase() + line.slice(1), note: null })

  // Map both the canonical (plural) name and the singular name to the same part.
  const partMap = new Map<string, ItemPart>()
  for (const p of parts) {
    partMap.set(deAccent(p.name.toLowerCase()), p)
    if (p.ingredientSingularName) partMap.set(deAccent(p.ingredientSingularName.toLowerCase()), p)
  }
  const deHyphen = (s: string) => s.replace(/-/g, ' ')

  function resolvePart(expression: string, name: string): { itemId: number; variantText: string | null } | null {
    const normExpr = deAccent(expression.toLowerCase())

    // 1. Exact match
    const exact = partMap.get(normExpr)
    if (exact) {
      // Use == to tolerate int4 (number) vs bigserial (string) type mismatch across DB columns
      // eslint-disable-next-line eqeqeq
      const matchedItem = items.find(i => i.id == exact.itemId)
      if (matchedItem) return { itemId: matchedItem.id, variantText: formatVariantText(name, matchedItem.name) }
    }

    // 2. Word-set fallback: handles size/prep words preceding the part name
    //    e.g. "large garlic cloves" → part "garlic cloves" → Garlic
    //    Only checks multi-word keys to avoid single-word false positives.
    const exprWords = normExpr.split(/\s+/).map(w => w.replace(/[^a-z]/g, '')).filter(Boolean)
    let bestPart: ItemPart | null = null
    let bestKeyLen = 0
    for (const [key, part] of partMap) {
      const keyWords = key.split(/\s+/).map(w => w.replace(/[^a-z]/g, '')).filter(Boolean)
      if (keyWords.length < 2) continue
      if (key.length <= bestKeyLen) continue
      if (keyWords.every(kw => exprWords.some(ew => wordMatchesWithPlural(kw, ew)))) {
        bestPart = part
        bestKeyLen = key.length
      }
    }
    if (bestPart) {
      // eslint-disable-next-line eqeqeq
      const matchedItem = items.find(i => i.id == bestPart!.itemId)
      if (matchedItem) return { itemId: matchedItem.id, variantText: formatVariantText(name, matchedItem.name) }
    }

    return null
  }

  let s = normalizeForParsing(line)
  const normalizeUnit = (w: string) => w.toLowerCase().replace(/\.+$/, '')

  // 1. Detect compound measurement: "1 28-oz. can crushed tomatoes"
  //    → count=1, quantity=28, unit=oz, rest="crushed tomatoes"
  let count: number | null = null
  let quantity: number | null = null
  let unitId: number | null = null
  let modifier: string | null = null

  const compoundMatch = s.match(/^(\d+)\s+(\d+\.?\d*)\s*-\s*([a-zA-Z]+\.?)\s+([a-zA-Z]+)\s+([\s\S]+)$/i)
  if (compoundMatch) {
    const candidateUnit = normalizeUnit(compoundMatch[3])
    const canonical = UNIT_ALIASES[candidateUnit]
    const id = canonical ? unitNameToId.get(canonical) : undefined
    if (id != null) {
      count    = parseInt(compoundMatch[1])
      quantity = parseFloat(compoundMatch[2])
      unitId   = id
      modifier = compoundMatch[4].toLowerCase()
      s        = compoundMatch[5].trim()
    }
  }

  if (unitId === null) {
    // 2. Extract leading number (mixed fraction, simple fraction, decimal, integer)
    let parsedNumber: number | null = null
    const numMatch = s.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d*\.?\d+)\s*/)
    if (numMatch) {
      parsedNumber = parseNumber(numMatch[1].trim())
      s = s.slice(numMatch[0].length)
    }

    // 2b. Parenthetical measurement: "1 (3.5-oz.) jar capers" → count=1, quantity=3.5, unit=oz, modifier=jar
    if (parsedNumber !== null && s.startsWith('(')) {
      const pm = s.match(/^\((\d+\.?\d*)\s*-?\s*([a-zA-Z]+\.?)\)\s+([a-zA-Z]+)\s+([\s\S]+)$/)
      if (pm) {
        const candidateUnit = normalizeUnit(pm[2])
        const canonical = UNIT_ALIASES[candidateUnit]
        const id = canonical ? unitNameToId.get(canonical) : undefined
        if (id != null) {
          count        = Number.isInteger(parsedNumber) ? parsedNumber : null
          quantity     = parseFloat(pm[1])
          unitId       = id
          modifier     = pm[3].toLowerCase()
          s            = pm[4].trim()
          parsedNumber = null
        }
      }
    }

    // 3. Extract unit — strip trailing periods, try two-word ("fl oz") then one-word
    const twoWordMatch = s.match(/^([a-zA-Z]+\.?\s+[a-zA-Z]+\.?)\s+/i)
    if (twoWordMatch) {
      const canonical = UNIT_ALIASES[normalizeUnit(twoWordMatch[1])]
      const id = canonical ? unitNameToId.get(canonical) : undefined
      if (id != null) { unitId = id; s = s.slice(twoWordMatch[0].length) }
    }

    if (unitId === null) {
      const oneWordMatch = s.match(/^([a-zA-Z]+\.?)\s*/i)
      if (oneWordMatch && s[oneWordMatch[1].length] !== '-') {
        const word = normalizeUnit(oneWordMatch[1])
        const canonical = UNIT_ALIASES[word]
        const id = canonical ? unitNameToId.get(canonical) : undefined
        if (id != null) {
          unitId = id
          s = s.slice(oneWordMatch[0].length)
        } else {
          if (parsedNumber !== null && word.length <= 6) {
            // Number followed by short unrecognized word — likely an unknown unit,
            // but first check if the remaining text contains a known food item.
            // If it does, treat as a unitless count (e.g. "9 eggs", "2 large onions").
            const remaining = (oneWordMatch[1] + ' ' + s.slice(oneWordMatch[0].length)).trim().toLowerCase()
            const hasItem = items.some(fi => itemMatches(fi.name.toLowerCase(), remaining))
            if (!hasItem) return fallback()
            // else: fall through; word stays in s as part of the name
          }
        }
      }
    }

    // Food-qualifier-unit look-ahead: handles bare "<food> <unit>" (e.g. "garlic clove").
    // Note: with modifier extraction disabled, size words like "large" precede the food
    // token and block this look-ahead for inputs like "large garlic clove".
    if (unitId === null && parsedNumber !== null) {
      const fqMatch = s.match(/^([a-zA-Z]+)\s+([a-zA-Z]+\.?)\s*/i)
      if (fqMatch) {
        const potentialUnit = normalizeUnit(fqMatch[2])
        const canonical = UNIT_ALIASES[potentialUnit]
        const id = canonical ? unitNameToId.get(canonical) : undefined
        if (id != null) {
          const potentialFood = fqMatch[1].toLowerCase()
          const isFoodToken = items.some(fi => itemMatchesPrecise(fi.name.toLowerCase(), potentialFood))
          if (isFoodToken) {
            unitId = id
            // Keep food qualifier in s; advance past the unit word only
            s = fqMatch[1] + ' ' + s.slice(fqMatch[0].length)
          }
        }
      }
    }

    // bias to quantity: use quantity when unit matched, count for unitless integers
    if (parsedNumber !== null) {
      if (unitId !== null) quantity = parsedNumber
      else if (Number.isInteger(parsedNumber)) count = parsedNumber
      else quantity = parsedNumber
    }
  }

  // 4. Strip parenthetical and comma-suffix from name to improve item matching.
  //    Parenthetical content is captured as parenNote and returned in the note field.
  //    Comma-suffix is preserved in commaNote and appended to variantText.
  let name = s.trim()
  let parenNote: string | null = null
  // Only the first parenthetical is captured; subsequent ones flow through to variantText/commaNote.
  const parenMatch = name.match(/^(.*?)\s*\(([^)]+)\)(.*)$/)
  if (parenMatch) {
    // extra: leading ')' chars in m[3] that closed a nested paren (e.g. "(sifted (twice))")
    const extra = parenMatch[3].match(/^\)+/)?.[0] ?? ''
    parenNote = parenMatch[2].trim() ? `(${parenMatch[2].trim()}${extra})` : null
    name = (parenMatch[1] + parenMatch[3].slice(extra.length)).trim()
  }
  let commaNote: string | null = null
  const commaIdx = name.indexOf(',')
  if (commaIdx > 0) {
    const suffix = name.slice(commaIdx + 1).trim()
    if (suffix) commaNote = suffix
    name = name.slice(0, commaIdx).trim()
  }

  if (!name) return fallback()

  // If no numeric quantity was extracted there is nothing structured to preserve —
  // fall back to text so the user sees the full original line and can fix it.
  if (count === null && quantity === null) {
    // No quantity — still try item matching; if found, return as a structured
    // ingredient with the original line as variantText.
    const nameLowerNoQty = deHyphen(name.toLowerCase())
    // For no-qty paths, use the full s (preserves commas and parens) as the variantText basis.
    const noQtyPart = resolvePart(nameLowerNoQty, line)
    if (noQtyPart) {
      return { kind: 'ingredient', name: '', itemId: noQtyPart.itemId, count: null, quantity: null, unitId: null, modifier, variantText: noQtyPart.variantText, note: null }
    }
    let noQtyMatch: { id: number; name: string } | null = null
    for (const fi of items) {
      if (itemMatchesPrecise(deHyphen(fi.name.toLowerCase()), nameLowerNoQty)) {
        if (!noQtyMatch || fi.name.length > noQtyMatch.name.length) noQtyMatch = fi
      }
    }
    if (!noQtyMatch) {
      for (const fi of items) {
        if (itemMatches(deHyphen(fi.name.toLowerCase()), nameLowerNoQty)) {
          if (!noQtyMatch || fi.name.length > noQtyMatch.name.length) noQtyMatch = fi
        }
      }
    }
    if (noQtyMatch) {
      const vt = formatVariantText(s.trim(), noQtyMatch.name)
      return { kind: 'ingredient', name: '', itemId: noQtyMatch.id, count: null, quantity: null, unitId: null, modifier, variantText: vt.toLowerCase() === noQtyMatch.name.toLowerCase() ? null : vt, note: null }
    }
    return fallback()
  }

  const nameLower = deHyphen(name.toLowerCase())

  // 5a. Part lookup — before item name matching so explicit mappings take priority
  const withQtyPart = resolvePart(nameLower, name)
  if (withQtyPart) {
    const base = withQtyPart.variantText
    const vt = commaNote ? (base ? `${base}, ${commaNote}` : commaNote) : base
    return { kind: 'ingredient', name: '', itemId: withQtyPart.itemId, count, quantity, unitId, modifier, variantText: vt, note: parenNote }
  }

  // 5c. Precise match — include formatted name + comma-suffix in variantText so the
  //     display is not just "Divided" or "Rinsed" with the item name hidden behind a link.
  let bestPrecise: { id: number; name: string } | null = null
  for (const fi of items) {
    if (itemMatchesPrecise(deHyphen(fi.name.toLowerCase()), nameLower)) {
      if (!bestPrecise || fi.name.length > bestPrecise.name.length) bestPrecise = fi
    }
  }
  if (bestPrecise) {
    const base = formatVariantText(name, bestPrecise.name)
    const vt = commaNote ? `${base}, ${commaNote}` : null
    return { kind: 'ingredient', name: '', itemId: bestPrecise.id, count, quantity, unitId, modifier, variantText: vt, note: parenNote }
  }

  // 5d. Loose match — preserve full parsed name in variantText; append comma-suffix if present
  let bestLoose: { id: number; name: string } | null = null
  for (const fi of items) {
    if (itemMatches(deHyphen(fi.name.toLowerCase()), nameLower)) {
      if (!bestLoose || fi.name.length > bestLoose.name.length) bestLoose = fi
    }
  }
  if (bestLoose) {
    const base = formatVariantText(name, bestLoose.name)
    const vt = commaNote ? `${base}, ${commaNote}` : base
    return { kind: 'ingredient', name: '', itemId: bestLoose.id, count, quantity, unitId, modifier, variantText: vt, note: parenNote }
  }

  // 5f. Full-text retry — comma-stripped name matched nothing; try full s with comma
  //     e.g. "boneless, skinless chicken breasts" → word-set match to "Chicken Breasts"
  if (commaNote) {
    const fullLower = deHyphen(s.trim().toLowerCase())
    let bestFull: { id: number; name: string } | null = null
    for (const fi of items) {
      if (itemMatches(deHyphen(fi.name.toLowerCase()), fullLower)) {
        if (!bestFull || fi.name.length > bestFull.name.length) bestFull = fi
      }
    }
    if (bestFull) {
      const vt = formatVariantText(s.trim(), bestFull.name)
      return { kind: 'ingredient', name: '', itemId: bestFull.id, count, quantity, unitId, modifier, variantText: vt, note: null }
    }
  }

  // 5e. No match — use original s (includes comma suffix) so nothing is dropped
  const rawVt = s.trim()
  return { kind: 'ingredient', name: '', itemId: catchallItemId, count, quantity, unitId, modifier, variantText: rawVt ? rawVt.charAt(0).toUpperCase() + rawVt.slice(1) : null, note: null }
}
