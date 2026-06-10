import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getDb } from '@gourmise/db'
import { extractFromPdf, extractFromHtml, parseIngredientLine, type ParsedIngredient, type ItemPart } from '@gourmise/ingest'

// Uses local postgres — DATABASE_URL must be set in environment
const sql = getDb()

const FIXTURES = join(__dirname, '../../../lib/ingest/test/fixtures/reference')

// ---------------------------------------------------------------------------
// Shared DB state — loaded once for all tests
// ---------------------------------------------------------------------------

let unitNameToId: Map<string, number>
let items: Array<{ id: number; name: string }>
let parts: ItemPart[]
let catchallItemId: number

beforeAll(async () => {
  const [units, itemRows, partRows] = await Promise.all([
    sql<Array<{ id: number; name: string }>>`SELECT id, name FROM unit ORDER BY id`,
    sql<Array<{ id: number; name: string }>>`
      SELECT id, name FROM item WHERE deleted_at IS NULL AND chef_id IS NULL ORDER BY id
    `,
    sql<Array<{ name: string; item_id: number }>>`SELECT name, item_id FROM item_part`,
  ])
  unitNameToId = new Map(units.map(u => [u.name, u.id]))
  items = itemRows
  parts = partRows.map(p => ({ name: p.name, itemId: p.item_id }))

  const catchall = items.find(i => i.name === 'Other')
  if (!catchall) throw new Error('Catchall item "Other" not found in catalog')
  catchallItemId = catchall.id
})

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function parse(line: string): ParsedIngredient {
  return parseIngredientLine(line, unitNameToId, items, parts, catchallItemId)
}

function foodNamed(name: string): number {
  const item = items.find(f => f.name.toLowerCase() === name.toLowerCase())
  if (!item) throw new Error(`Food item not found in catalog: "${name}"`)
  return item.id
}

function unitNamed(name: string): number {
  const id = unitNameToId.get(name)
  if (id == null) throw new Error(`Unit not found: "${name}"`)
  return id
}

// ---------------------------------------------------------------------------
// Extraction smoke tests — confirm fixture files yield the expected line count
// ---------------------------------------------------------------------------

describe('extraction — PDF (WPRM Lemon Pepper Grilled Chicken)', () => {
  it('extracts 9 ingredient lines', async () => {
    const pdf = readFileSync(join(FIXTURES, 'pdf/lemon-pepper-grilled-chicken-wprm.pdf'))
    const { ingredients } = await extractFromPdf(pdf)
    expect(ingredients).toHaveLength(9)
  })
})

describe('extraction — HTML (NYT Cooking Asparagus Tart)', () => {
  it('extracts 16 ingredient lines', () => {
    const html = readFileSync(join(FIXTURES, 'html/asparagus-tart-nytimes.html'), 'utf-8')
    const { ingredients } = extractFromHtml(html)
    expect(ingredients).toHaveLength(16)
  })
})

// ---------------------------------------------------------------------------
// Parser regression suite — literal strings against real catalog
//
// food: string | null  — expected catalog item name; null means expect catchall
// unit?: string | null — unit name to assert; null asserts unitId is null; omit to skip
// quantity?: any       — allows expect.closeTo() for irrational fractions
// count?              — unitless integer count
// modifier?           — compound modifier (e.g. 'can'); null asserts no modifier
// ---------------------------------------------------------------------------

type ParseCase = {
  line: string
  food: string | null
  unit?: string | null
  quantity?: number | string | null
  count?: number
  modifier?: string | null
  variantText?: string
  note?: string | null
}

const cases: ParseCase[] = [
  // --- quantity + unit ---
  { line: '1 ½ lb chicken breasts, about 3-4',                food: 'Chicken Breasts',  unit: 'lb',   quantity: 1.5,                       variantText: 'Chicken Breasts, about 3-4' },
  { line: '⅓ cup fresh lemon juice',                          food: 'Lemons',           unit: 'cup',  quantity: expect.closeTo(1/3, 5),    variantText: 'Fresh lemon juice' },
  { line: '⅓ cup olive oil',                                  food: 'Olive Oil',        unit: 'cup',  quantity: expect.closeTo(1/3, 5),    variantText: null },
  { line: '1 Tbsp honey',                                     food: 'Honey',            unit: 'tbsp', quantity: 1,                         variantText: null },
  { line: '1 tsp lemon zest',                                 food: 'Lemons',           unit: 'tsp',  quantity: 1,                         variantText: 'Lemon zest' },
  { line: '½ tsp onion powder',                               food: 'Onion Powder',     unit: 'tsp',  quantity: 0.5,                       variantText: null },
  { line: '½ tsp salt',                                       food: 'Salt',             unit: 'tsp',  quantity: 0.5,                       variantText: null },
  { line: '1/2 teaspoon fine sea salt, or to taste',          food: 'Sea Salt',         unit: 'tsp',  quantity: 0.5,                       variantText: 'Fine Sea Salt, or to taste' },
  { line: '1 1/2 tablespoons chopped fresh tarragon',         food: 'Tarragon',         unit: 'tbsp', quantity: 1.5,                       variantText: 'Chopped fresh Tarragon' },
  { line: '8 ounces thin asparagus, trimmed',                 food: 'Asparagus',        unit: 'oz',   quantity: 8,                         variantText: 'Thin Asparagus, trimmed' },
  { line: '2 tablespoons grated Parmesan',                    food: 'Parmesan',         unit: 'tbsp', quantity: 2,                         variantText: 'Grated Parmesan' },
  { line: '1 1/2 ounces Parmesan, shaved or grated',          food: 'Parmesan',         unit: 'oz',   quantity: 1.5,                       variantText: 'Parmesan, shaved or grated' },
  { line: '1 cup soft goat cheese',                           food: 'Goat Cheese',      unit: 'cup',  quantity: 1,                         variantText: 'Soft Goat Cheese' },
  { line: '1 cup crème fraîche',                              food: 'Crème Fraîche',    unit: 'cup',  quantity: 1,                         variantText: null },
  { line: '1 cup creme fraiche',                              food: 'Crème Fraîche',    unit: 'cup',  quantity: 1,                         variantText: null },

  // --- count (unitless) ---
  { line: '2 garlic clovesminced',                            food: 'Garlic',          unit: null, count: 2, variantText: 'Garlic clovesminced' },
  { line: '1 large egg, lightly beaten, at room temperature', food: 'Eggs',            unit: null, count: 1, modifier: null, variantText: 'Large egg, lightly beaten, at room temperature' },
  { line: '1 large garlic clove, finely grated or minced',    food: 'Garlic',          unit: null, count: 1, modifier: null, variantText: 'Large Garlic clove, finely grated or minced' },
  { line: '1 sheet or square all-butter puff pastry',         food: 'Puff Pastry',     unit: null, count: 1, variantText: 'Sheet or square all-butter Puff Pastry' },
  { line: '3 boneless, skinless chicken breasts',             food: 'Chicken Breasts', unit: null, count: 3, variantText: 'Boneless, skinless Chicken Breasts' },

  // --- no quantity ---
  { line: 'Pinch of freshly grated nutmeg',  food: 'Nutmeg',               variantText: 'Pinch of freshly grated Nutmeg' },
  { line: 'All-purpose flour, for dusting',  food: 'All Purpose Flour',    variantText: 'All Purpose Flour, for dusting' },
  { line: 'Extra-virgin olive oil',          food: 'Extra Virgin Olive Oil', variantText: null },
  { line: 'Freshly ground black pepper',     food: 'Black Pepper',         variantText: 'Freshly ground Black Pepper' },
  { line: 'Red-pepper flakes (optional)',     food: 'Red Pepper Flakes',    variantText: 'Red Pepper Flakes (optional)' },

  // --- c. unit alias ---
  { line: '1/2 c. extra-virgin olive oil, divided', food: 'Extra Virgin Olive Oil', unit: 'cup', quantity: 0.5, variantText: 'Extra Virgin Olive Oil, divided' },

  // --- parenthetical measurement ---
  { line: '1 (3.5-oz.) jar capers, rinsed', food: 'Capers', unit: 'oz', quantity: 3.5, count: 1, modifier: 'jar', variantText: 'Capers, rinsed' },

  // --- catchall (no matching catalog item) ---
  { line: '1 ½ tsp cracked pepperdivided',           food: null, unit: 'tsp',  quantity: 1.5, variantText: 'Cracked pepperdivided' },
  { line: '1/2 tablespoon finely grated lemon zest', food: 'Lemons', unit: 'tbsp', quantity: 0.5, variantText: 'Finely grated lemon zest' },
]

describe('parseIngredientLine against real catalog', () => {
  it.each(cases)('$line', ({ line, food, unit, quantity, count, modifier, variantText, note }) => {
    const expected: Record<string, unknown> = { kind: 'ingredient' }
    expected.itemId = food != null ? foodNamed(food) : catchallItemId
    if (unit !== undefined)      expected.unitId    = unit != null ? unitNamed(unit) : null
    if (quantity !== undefined)  expected.quantity  = quantity
    if (count !== undefined)     expected.count     = count
    if (modifier !== undefined)  expected.modifier  = modifier
    if (variantText !== undefined) expected.variantText = variantText
    expected.note = note ?? null
    expect(parse(line)).toMatchObject(expected)
  })
})
