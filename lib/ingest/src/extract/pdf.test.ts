import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { extractFromPdf, extractImagesFromPdf, resplitConcatenatedIngredients } from './pdf'

const fixture = (name: string) =>
  readFileSync(join(__dirname, '../../test/fixtures/reference/pdf', name))

// ---------------------------------------------------------------------------
// WPRM (WordPress Recipe Maker) print PDF
// Structure: TOC headings (Ingredients / Instructions) near top, then metadata
// blob, then ingredient lines (all quantity-prefixed), then numbered steps.
// ---------------------------------------------------------------------------
describe('extractFromPdf — WPRM print layout', () => {
  const pdf = fixture('lemon-pepper-grilled-chicken-wprm.pdf')

  it('extracts all 9 ingredient lines', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toHaveLength(9)
  })

  it('ingredient lines include expected entries', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toEqual(expect.arrayContaining([
      expect.stringContaining('chicken breast'),
      expect.stringContaining('lemon juice'),
      expect.stringContaining('olive oil'),
      expect.stringContaining('honey'),
      expect.stringContaining('lemon zest'),
      expect.stringContaining('garlic'),
      expect.stringContaining('onion powder'),
      expect.stringContaining('pepper'),
      expect.stringContaining('salt'),
    ]))
  })

  it('extracts at least 7 steps (extra post-recipe content is acceptable)', async () => {
    const { steps } = await extractFromPdf(pdf)
    expect(steps.length).toBeGreaterThanOrEqual(7)
  })

  it('steps contain meaningful content', async () => {
    const { steps } = await extractFromPdf(pdf)
    expect(steps[0]).toMatch(/olive oil|lemon juice|marinade/i)
    expect(steps.some(s => /freeze|leftovers|airtight/i.test(s))).toBe(true)
  })

  it('does not include noise lines (URLs, ratings, nutrition)', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    for (const line of ingredients) {
      expect(line).not.toMatch(/^https?:\/\//)
      expect(line).not.toMatch(/votes?/i)
      expect(line).not.toMatch(/calories/i)
    }
  })
})

// ---------------------------------------------------------------------------
// This Old Gal — word-glomming regression
// Structure: ingredient name and preparation run together without spaces in
// naive text extraction (e.g. "Beef Sirloin Steaksliced", "Onionsliced").
// The positional gap-aware extractor must insert spaces correctly.
// ---------------------------------------------------------------------------
describe('extractFromPdf — This Old Gal word-glomming layout', () => {
  const pdf = fixture('beef-stroganoff-this-old-gal.pdf')

  it('does not glom ingredient names with preparation text', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    for (const line of ingredients) {
      // No word should run directly into a lowercase preparation verb
      expect(line).not.toMatch(/[A-Za-z][A-Z][a-z].*[a-z]{2,}[A-Z]/)
      expect(line).not.toMatch(/Steak\S/)
      expect(line).not.toMatch(/Onion\S/)
      expect(line).not.toMatch(/Garlic\S/)
    }
  })

  it('extracts ingredient lines with correct spacing', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toEqual(expect.arrayContaining([
      expect.stringContaining('Beef Sirloin Steak sliced'),
      expect.stringContaining('Yellow/Brown Onion sliced'),
      expect.stringContaining('Fresh Garlic minced'),
    ]))
  })

  it('extracts all 14 ingredients', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toHaveLength(14)
  })
})

// ---------------------------------------------------------------------------
// Preppy Kitchen — comma-note sub-measurement split regression
// Structure: single ingredient line with a "divided X cups for Y" preparation
// note that contains number+unit patterns which must NOT be treated as new
// ingredient starts. E.g. "3 cups all-purpose flour 360g, divided 2 1/2 cups
// for crust and 1/2 cup for filling" must remain one line.
// ---------------------------------------------------------------------------
describe('extractFromPdf — Preppy Kitchen comma-note split regression', () => {
  const pdf = fixture('lemon-bars-preppy-kitchen.pdf')

  it('extracts all 8 ingredients', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toHaveLength(8)
  })

  it('does not split the divided flour ingredient into multiple lines', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    const flourLine = ingredients.find(l => l.includes('flour'))
    expect(flourLine).toBeDefined()
    // Full preparation note must be intact on the same line
    expect(flourLine).toContain('divided')
    expect(flourLine).toContain('2 1/2 cups for crust')
    expect(flourLine).toContain('1/2 cup for filling')
  })

  it('includes expected ingredient lines', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toEqual(expect.arrayContaining([
      expect.stringContaining('all-purpose flour'),
      expect.stringContaining('powdered sugar'),
      expect.stringContaining('salt'),
      expect.stringContaining('butter'),
      expect.stringContaining('lemon'),
      expect.stringContaining('sugar'),
      expect.stringContaining('eggs'),
    ]))
  })
})

// ---------------------------------------------------------------------------
// NYT Cooking — multi-signal line-joining regression
// Structure: two-column NYT print layout; ingredients wrap mid-line across
// multiple join patterns: range quantity ("1½ to" / "2 pounds"), mid-food-name
// ("cannellini" / "beans, rinsed"), and dangling connectors ("smashed and" /
// "chopped", "parsley, plus" / "more for serving").
// ---------------------------------------------------------------------------
describe('extractFromPdf — NYT Cooking line-joining regression', () => {
  const pdf = fixture('slow-cooker-garlic-chicken-nyt.pdf')

  it('extracts 11 ingredient lines (page 1 + page 2 spillover, including Yield noise)', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toHaveLength(11)
  })

  it('captures page 2 spillover ingredients', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toEqual(expect.arrayContaining([
      expect.stringContaining('lemon, juiced'),
      expect.stringContaining('Kosher salt'),
      expect.stringContaining('sour cream'),
    ]))
  })

  it('does not include post-recipe noise in spillover', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    for (const line of ingredients) {
      expect(line).not.toMatch(/Private Notes/i)
      expect(line).not.toMatch(/Leave a Private Comment/i)
    }
  })

  it('joins range quantity split ("1½ to 2 pounds")', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toEqual(expect.arrayContaining([
      expect.stringMatching(/1[½½] to 2 pounds boneless.*chicken thighs/i),
    ]))
  })

  it('joins mid-food-name wrap ("cannellini beans, rinsed")', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toEqual(expect.arrayContaining([
      expect.stringContaining('cannellini beans, rinsed'),
    ]))
  })

  it('joins dangling "and" ("smashed and chopped")', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toEqual(expect.arrayContaining([
      expect.stringContaining('smashed and chopped'),
    ]))
  })

  it('joins dangling "plus" ("parsley, plus more for serving")', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toEqual(expect.arrayContaining([
      expect.stringContaining('parsley, plus more for serving'),
    ]))
  })
})

// ---------------------------------------------------------------------------
// WPRM print PDF — spaced-letter font rendering + standalone step numbers
// Structure: bold headings extracted with spaced letters ("INGREDIEN T S"),
// step numbers on their own lines ("1", "2" …), NOTES section on page 2 that
// appears before the step continuation in the content stream.
// ---------------------------------------------------------------------------
describe('extractFromPdf — WPRM spaced-letter headings + standalone step numbers', () => {
  const pdf = fixture('cheesy-cabbage-steaks-wprm.pdf')

  it('extracts 7 ingredient lines', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toHaveLength(7)
  })

  it('ingredient lines include expected entries', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toEqual(expect.arrayContaining([
      expect.stringContaining('green cabbage'),
      expect.stringContaining('olive oil'),
      expect.stringContaining('parmesan'),
      expect.stringContaining('garlic powder'),
      expect.stringContaining('marinara'),
      expect.stringContaining('mozzarella'),
      expect.stringContaining('pepperoni'),
    ]))
  })

  it('does not include equipment items as ingredients', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    for (const line of ingredients) {
      expect(line).not.toMatch(/baking sheet/i)
      expect(line).not.toMatch(/cutting board/i)
    }
  })

  it('does not include false-positive step prose as ingredients', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    for (const line of ingredients) {
      expect(line).not.toMatch(/slices\/steaks/i)
    }
  })

  it('extracts 4 steps', async () => {
    const { steps } = await extractFromPdf(pdf)
    expect(steps).toHaveLength(4)
  })

  it('steps contain meaningful content', async () => {
    const { steps } = await extractFromPdf(pdf)
    expect(steps[0]).toMatch(/preheat/i)
    expect(steps[1]).toMatch(/cabbage/i)
    expect(steps[2]).toMatch(/olive oil|parmesan|brush/i)
    expect(steps[3]).toMatch(/marinara|pesto|mozzarella/i)
  })

  it('does not include NOTES content in steps', async () => {
    const { steps } = await extractFromPdf(pdf)
    for (const step of steps) {
      expect(step).not.toMatch(/you may also like/i)
    }
  })
})

// ---------------------------------------------------------------------------
// WPRM print PDF — long steps spanning 4-6 PDF lines
// Structure: standard WPRM layout with 10 numbered steps, several of which
// wrap across more than 3 PDF lines. Validates that MAX_LINES_PER_STEP
// (the safety backstop) does not truncate mid-sentence.
// Notes/blog content after the last step may appear as extra steps — that is
// acceptable: we prefer over-inclusion to dropping real step content.
// ---------------------------------------------------------------------------
describe('extractFromPdf — WPRM long steps (Amanda Haas Meatballs)', () => {
  const pdf = fixture('amanda-haas-meatballs-wprm.pdf')

  it('extracts at least 10 steps (extra post-recipe content is acceptable)', async () => {
    const { steps } = await extractFromPdf(pdf)
    expect(steps.length).toBeGreaterThanOrEqual(10)
  })

  it('step 7 is complete — not truncated before "tomato sauce." (4-line step)', async () => {
    const { steps } = await extractFromPdf(pdf)
    const step7 = steps.find(s => s.includes('roasting pan'))
    expect(step7).toBeDefined()
    expect(step7).toMatch(/tomato sauce\./)
  })

  it('step 3 is complete — not truncated before "salt if needed." (6-line step)', async () => {
    const { steps } = await extractFromPdf(pdf)
    const step3 = steps.find(s => s.includes('ricotta') && s.includes('eggs') && s.includes('milk'))
    expect(step3).toBeDefined()
    expect(step3).toContain('salt if needed')
  })

  it('step 5 is complete — not truncated before "300 degrees F." (4-line step)', async () => {
    const { steps } = await extractFromPdf(pdf)
    const step5 = steps.find(s => s.includes('baking sheets') && s.includes('browned'))
    expect(step5).toBeDefined()
    expect(step5).toContain('300 degrees F')
  })

  it('extracts 14 ingredient lines', async () => {
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toHaveLength(14)
  })
})

// ---------------------------------------------------------------------------
// resplitConcatenatedIngredients — unit tests
// ---------------------------------------------------------------------------
describe('resplitConcatenatedIngredients', () => {
  it('does not split a single ingredient with a comma preparation note', () => {
    expect(resplitConcatenatedIngredients(
      '3 cups all-purpose flour 360g, divided 2 1/2 cups for crust and 1/2 cup for filling'
    )).toEqual([
      '3 cups all-purpose flour 360g, divided 2 1/2 cups for crust and 1/2 cup for filling',
    ])
  })

  it('splits a concatenated blob with no comma notes', () => {
    const result = resplitConcatenatedIngredients('1 cup butter 2 cups flour 1 tsp vanilla')
    expect(result.length).toBeGreaterThan(1)
    expect(result[0]).toContain('butter')
    expect(result[1]).toContain('flour')
  })

  it('splits on unicode fractions between ingredients', () => {
    // Space before the fraction is required for the regex to fire
    const result = resplitConcatenatedIngredients('1 cup butter ½ cup sugar 1 tsp vanilla')
    expect(result).toHaveLength(3)
    expect(result[0]).toBe('1 cup butter')
    expect(result[1]).toBe('½ cup sugar')
    expect(result[2]).toBe('1 tsp vanilla')
  })

  it('splits correctly when the comma note belongs to a later part', () => {
    // First ingredient has no comma; second has a comma note — split should still happen
    const result = resplitConcatenatedIngredients('1 cup butter 2 cups flour, sifted')
    expect(result).toHaveLength(2)
    expect(result[0]).toBe('1 cup butter')
    expect(result[1]).toBe('2 cups flour, sifted')
  })

  it('returns the line unchanged when shorter than 30 characters', () => {
    expect(resplitConcatenatedIngredients('1 cup flour')).toEqual(['1 cup flour'])
  })
})

// ---------------------------------------------------------------------------
// extractImagesFromPdf — JPEG scanning
// ---------------------------------------------------------------------------

function makeJpeg(sizeBytes: number): Buffer {
  const soi = Buffer.from([0xff, 0xd8, 0xff])
  const eoi = Buffer.from([0xff, 0xd9])
  const body = Buffer.alloc(sizeBytes - 5) // soi(3) + eoi(2) = 5 bytes overhead
  return Buffer.concat([soi, body, eoi])
}

describe('extractImagesFromPdf', () => {
  it('returns empty array when no JPEG markers present', () => {
    const buf = Buffer.from('not a pdf with images')
    expect(extractImagesFromPdf(buf)).toEqual([])
  })

  it('ignores JPEGs smaller than 30KB (thumbnails/artifacts)', () => {
    const jpeg = makeJpeg(1000)
    expect(extractImagesFromPdf(jpeg)).toEqual([])
  })

  it('extracts a single JPEG meeting the size threshold', () => {
    const jpeg = makeJpeg(31000)
    const results = extractImagesFromPdf(jpeg)
    expect(results).toHaveLength(1)
    expect(results[0].length).toBe(31000)
  })

  it('extracts multiple JPEGs from a single buffer', () => {
    const a = makeJpeg(31000)
    const b = makeJpeg(80000)
    const buf = Buffer.concat([Buffer.from('%PDF noise'), a, Buffer.from('more pdf bytes'), b])
    const results = extractImagesFromPdf(buf)
    expect(results).toHaveLength(2)
  })

  it('skips small JPEGs but keeps large ones in a mixed buffer', () => {
    const small = makeJpeg(500)
    const large = makeJpeg(31000)
    const buf = Buffer.concat([small, large])
    const results = extractImagesFromPdf(buf)
    expect(results).toHaveLength(1)
    expect(results[0].length).toBe(31000)
  })
})
