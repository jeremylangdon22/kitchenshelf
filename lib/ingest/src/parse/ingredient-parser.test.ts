import { describe, it, expect } from 'vitest'
import { parseIngredientLine, itemMatches, itemMatchesPrecise } from './ingredient-parser'

// Unit tests for pure functions — no DB needed

// Minimal fixture data mirroring real DB names
const units = new Map([
  ['tsp',  1],
  ['tbsp', 2],
  ['cup',  3],
  ['oz',   4],
  ['fl oz', 5],
  ['lb',   6],
  ['clove', 8],
])

const CATCHALL_ID = 99

const items = [
  { id: 10, name: 'Eggs' },
  { id: 11, name: 'Flour' },
  { id: 12, name: 'Butter' },
  { id: 13, name: 'Onion' },
  { id: 14, name: 'Tomatoes' },
  { id: 14.5, name: 'Diced Tomatoes' },
  { id: 15, name: 'Kosher Salt' },
  { id: 16, name: 'Olive Oil' },
  { id: 17, name: 'Garlic' },
  { id: 18, name: 'Cream Cheese' },
  { id: 19, name: 'Rice' },
  { id: 20, name: 'Yogurt' },
  { id: 21, name: 'Chicken Breasts' },
  { id: 22, name: 'Extra Virgin Olive Oil' },
  { id: 23, name: 'Capers' },
  { id: CATCHALL_ID, name: 'Other' },
]

const parse = (line: string) => parseIngredientLine(line, units, items, [], CATCHALL_ID)

// ---------------------------------------------------------------------------
// itemMatches
// ---------------------------------------------------------------------------

describe('itemMatches', () => {
  it('matches exact names', () => {
    expect(itemMatches('eggs', 'eggs')).toBe(true)
  })

  it('word-set: matches when fi word appears (as whole word) in parsed name', () => {
    expect(itemMatches('garlic', 'minced garlic')).toBe(true)
  })

  it('word-set: does NOT match derived products (lemon zest ≠ Lemon)', () => {
    expect(itemMatches('lemon', 'lemon zest')).toBe(false)
  })

  it('word-set: does NOT match derived products (lemon juice ≠ Lemon)', () => {
    expect(itemMatches('lemon', 'lemon juice')).toBe(false)
  })

  it('word-set: matches with plural tolerance in name (onion → yellow onions)', () => {
    expect(itemMatches('onion', 'yellow onions')).toBe(true)
  })

  it('matches simple plural (egg → eggs)', () => {
    expect(itemMatches('eggs', 'egg')).toBe(true)
  })

  it('matches -es plural (tomato → tomatoes)', () => {
    expect(itemMatches('tomatoes', 'tomato')).toBe(true)
  })

  it('does NOT match when suffix is more than a simple plural', () => {
    expect(itemMatches('salted butter', 'salt')).toBe(false)
  })

  it('word-set match: all words of fi appear in name (non-contiguous)', () => {
    expect(itemMatches('diced tomatoes', 'diced san marzano tomatoes')).toBe(true)
  })

  it('word-set: does NOT match when a word is missing', () => {
    expect(itemMatches('diced tomatoes', 'crushed tomatoes')).toBe(false)
  })

  it('does NOT match unrelated items', () => {
    expect(itemMatches('flour', 'eggs')).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// itemMatchesPrecise
// ---------------------------------------------------------------------------

describe('itemMatchesPrecise', () => {
  it('matches exact names', () => {
    expect(itemMatchesPrecise('eggs', 'eggs')).toBe(true)
  })

  it('matches fi is simple plural of name (egg → eggs)', () => {
    expect(itemMatchesPrecise('eggs', 'egg')).toBe(true)
  })

  it('matches name is simple plural of fi (onion → onions)', () => {
    expect(itemMatchesPrecise('onion', 'onions')).toBe(true)
  })

  it('does NOT match when fi is substring of a longer name', () => {
    expect(itemMatchesPrecise('tomatoes', 'crushed tomatoes')).toBe(false)
  })

  it('does NOT match when fi is substring of a much longer name', () => {
    expect(itemMatchesPrecise('tomatoes', 'diced san marzano tomatoes')).toBe(false)
  })

  it('does NOT match when suffix is more than a simple plural', () => {
    expect(itemMatchesPrecise('salted butter', 'salt')).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// parseIngredientLine
// ---------------------------------------------------------------------------

describe('parseIngredientLine', () => {
  describe('quantity + unit', () => {
    it('parses "1 cup flour"', () => {
      expect(parse('1 cup flour')).toMatchObject({
        kind: 'ingredient', quantity: 1, unitId: 3, itemId: 11,
      })
    })

    it('parses "3 tbs olive oil" ("tbs" as tbsp alias)', () => {
      expect(parse('3 tbs olive oil')).toMatchObject({
        kind: 'ingredient', quantity: 3, unitId: 2, itemId: 16, count: null, modifier: null,
      })
    })

    it('parses "3 tbs. olive oil" (period-stripped tbs alias)', () => {
      expect(parse('3 tbs. olive oil')).toMatchObject({
        kind: 'ingredient', quantity: 3, unitId: 2, itemId: 16,
      })
    })

    it('parses "3 Tbsp. kosher salt" (period-stripped unit alias)', () => {
      expect(parse('3 Tbsp. kosher salt')).toMatchObject({
        kind: 'ingredient', quantity: 3, unitId: 2, itemId: 15,
      })
    })

    it('parses "2 tsp olive oil"', () => {
      expect(parse('2 tsp olive oil')).toMatchObject({
        kind: 'ingredient', quantity: 2, unitId: 1, itemId: 16,
      })
    })

    it('parses "1/2 cup butter" (simple fraction)', () => {
      expect(parse('1/2 cup butter')).toMatchObject({
        kind: 'ingredient', quantity: 0.5, unitId: 3, itemId: 12,
      })
    })

    it('parses "1 1/2 cups flour" (mixed fraction)', () => {
      expect(parse('1 1/2 cups flour')).toMatchObject({
        kind: 'ingredient', quantity: 1.5, unitId: 3, itemId: 11,
      })
    })

    it('does not consume hyphenated compound as modifier — "1 3/4 cups medium-grain rice"', () => {
      expect(parse('1 3/4 cups medium-grain rice')).toMatchObject({
        kind: 'ingredient', quantity: 1.75, unitId: 3, modifier: null,
      })
    })

    it('parses "1 3/4 cups medium-grain rice (12 ounces; 350 g), rinsed until water runs clear (see notes)"', () => {
      expect(parse('1 3/4 cups medium-grain rice (12 ounces; 350 g), rinsed until water runs clear (see notes)')).toMatchObject({
        kind: 'ingredient', quantity: 1.75, unitId: 3, modifier: null,
        itemId: 19, variantText: 'Medium-grain Rice, rinsed until water runs clear (see notes)', note: '(12 ounces; 350 g)',
      })
    })

    it('parses "½ cup butter" (unicode fraction)', () => {
      expect(parse('½ cup butter')).toMatchObject({
        kind: 'ingredient', quantity: 0.5, unitId: 3, itemId: 12,
      })
    })

    it('parses "2 fl oz olive oil" (two-word unit)', () => {
      expect(parse('2 fl oz olive oil')).toMatchObject({
        kind: 'ingredient', quantity: 2, unitId: 5, itemId: 16,
      })
    })

    it('parses "1/2 c. extra-virgin olive oil, divided" — "c." as cup alias', () => {
      expect(parse('1/2 c. extra-virgin olive oil, divided')).toMatchObject({
        kind: 'ingredient', quantity: 0.5, unitId: 3, itemId: 22, variantText: 'Extra Virgin Olive Oil, divided',
      })
    })
  })

  describe('count (unitless)', () => {
    it('parses "9 eggs (lightly beaten)" — integer count, parenthetical stripped for matching', () => {
      expect(parse('9 eggs (lightly beaten)')).toMatchObject({
        kind: 'ingredient', count: 9, quantity: null, unitId: null,
        itemId: 10,
      })
    })

    it('parses "1 egg" — singular food item name matches plural DB entry', () => {
      expect(parse('1 egg')).toMatchObject({
        kind: 'ingredient', count: 1, quantity: null, unitId: null,
        itemId: 10,
      })
    })

    it('parses "2 onions, diced" — count, comma suffix stripped for matching', () => {
      expect(parse('2 onions, diced')).toMatchObject({
        kind: 'ingredient', count: 2, unitId: null, itemId: 13,
      })
    })

    it('parses "3 boneless, skinless chicken breasts" — full-text retry matches via word-set', () => {
      expect(parse('3 boneless, skinless chicken breasts')).toMatchObject({
        kind: 'ingredient', count: 3, quantity: null, unitId: null, modifier: null,
        itemId: 21, variantText: 'Boneless, skinless Chicken Breasts',
      })
    })
  })

  describe('compound measurement', () => {
    it('parses "1 28-oz. can crushed tomatoes" — loose match to Tomatoes, variantText preserves full name', () => {
      expect(parse('1 28-oz. can crushed tomatoes')).toMatchObject({
        kind: 'ingredient', count: 1, quantity: 28, unitId: 4,
        modifier: 'can', itemId: 14, variantText: 'Crushed Tomatoes', note: null,
      })
    })

    it('parses "1 28- oz.can diced San Marzano tomatoes" — word-set match to Diced Tomatoes', () => {
      expect(parse('1 28- oz.can diced San Marzano tomatoes')).toMatchObject({
        kind: 'ingredient', count: 1, quantity: 28, unitId: 4,
        modifier: 'can', itemId: 14.5, variantText: 'Diced San Marzano tomatoes', note: null,
      })
    })

    it('parses "1 (3.5-oz.) jar capers, rinsed" — parenthetical measurement + modifier', () => {
      expect(parse('1 (3.5-oz.) jar capers, rinsed')).toMatchObject({
        kind: 'ingredient', count: 1, quantity: 3.5, unitId: 4,
        modifier: 'jar', itemId: 23, variantText: 'Capers, rinsed',
      })
    })
  })

  describe('modifier (non-compound)', () => {
    it('parses "2 jars olives" — uses catchall when no food item matches', () => {
      expect(parse('2 jars olives')).toMatchObject({
        kind: 'ingredient', itemId: CATCHALL_ID,
      })
    })

    it('parses "1 large garlic clove, finely grated or minced" — size word stays in variantText, comma suffix appended', () => {
      expect(parse('1 large garlic clove, finely grated or minced')).toMatchObject({
        kind: 'ingredient', count: 1, unitId: null, modifier: null, itemId: 17,
        variantText: 'Large Garlic clove, finely grated or minced',
      })
    })

    it('parses "1 large egg, lightly beaten, at room temperature" — size word stays in variantText, comma suffix appended', () => {
      expect(parse('1 large egg, lightly beaten, at room temperature')).toMatchObject({
        kind: 'ingredient', count: 1, modifier: null, itemId: 10,
        variantText: 'Large egg, lightly beaten, at room temperature',
      })
    })

    it('parses "5 medium yellow onions (40 ounces; 1.13 kg), thinly sliced" — size word stays in variantText, paren goes to note', () => {
      expect(parse('5 medium yellow onions (40 ounces; 1.13 kg), thinly sliced')).toMatchObject({
        kind: 'ingredient', count: 5, modifier: null, itemId: 13,
        variantText: 'Medium yellow Onions, thinly sliced', note: '(40 ounces; 1.13 kg)',
      })
    })

    it('parses "1 container (6 oz) plain whole milk yogurt, optional" — container word stays in variantText, paren goes to note', () => {
      expect(parse('1 container (6 oz) plain whole milk yogurt, optional')).toMatchObject({
        kind: 'ingredient', count: 1, modifier: null, itemId: 20,
        variantText: 'Container plain whole milk Yogurt, optional', note: '(6 oz)',
      })
    })
  })

  describe('comma/paren stripping for item matching', () => {
    it('strips parenthetical so item still matches', () => {
      expect(parse('2 cups flour (sifted)')).toMatchObject({
        kind: 'ingredient', itemId: 11,
      })
    })

    it('captures parenthetical content in note field (with parens preserved)', () => {
      expect(parse('2 cups flour (about 250g)')).toMatchObject({
        kind: 'ingredient', itemId: 11, note: '(about 250g)',
      })
    })

    it('strips comma suffix so item still matches', () => {
      expect(parse('1 onion, finely chopped')).toMatchObject({
        kind: 'ingredient', itemId: 13,
      })
    })

    it('appends comma suffix to variantText', () => {
      expect(parse('1 onion, finely chopped')).toMatchObject({
        kind: 'ingredient', itemId: 13, variantText: 'Onion, finely chopped', note: null,
      })
    })

    it('appends long comma suffix to variantText — "for the shortbread, plus more for dusting"', () => {
      expect(parse('2/3 cup powdered sugar, for the shortbread, plus more for dusting')).toMatchObject({
        kind: 'ingredient', quantity: 2/3, variantText: expect.stringContaining('for the shortbread'), note: null,
      })
    })

    it('handles nested parens — trailing ) does not leak into name, note is balanced', () => {
      expect(parse('1 cup flour (sifted (twice))')).toMatchObject({
        kind: 'ingredient', itemId: 11, note: '(sifted (twice))',
      })
    })
  })

  describe('parenthetical note — path coverage', () => {
    it('no-quantity path: paren is preserved in variantText, note stays null (no duplication)', () => {
      // s.trim() is used for variantText in no-qty paths, so the paren is already visible there
      expect(parse('Extra virgin olive oil (for finishing)')).toMatchObject({
        kind: 'ingredient', itemId: 22, note: null,
        variantText: expect.stringContaining('(for finishing)'),
      })
    })

    it('catchall path: paren is preserved in variantText, note stays null', () => {
      // 5e uses s.trim() for variantText — paren is already there, no duplication needed
      expect(parse('2 cups mystery sauce (homemade)')).toMatchObject({
        kind: 'ingredient', itemId: CATCHALL_ID, note: null,
        variantText: expect.stringContaining('(homemade)'),
      })
    })
  })

  describe('catchall fallback', () => {
    it('uses catchall when unit is unrecognized and no food item found', () => {
      expect(parse('2 jars mystery sauce')).toMatchObject({
        kind: 'ingredient', itemId: CATCHALL_ID,
      })
    })

    it('uses catchall when no food item matches', () => {
      expect(parse('salt and pepper to taste')).toMatchObject({
        kind: 'ingredient', itemId: CATCHALL_ID,
        variantText: 'Salt and pepper to taste',
      })
    })

    it('resolves to ingredient when no number but item matches — variantText preserves full line ("Extra virgin olive oil for finishing")', () => {
      expect(parse('Extra virgin olive oil for finishing')).toMatchObject({
        kind: 'ingredient', itemId: 22, count: null, quantity: null, unitId: null,
        variantText: 'Extra Virgin Olive Oil for finishing', note: null,
      })
    })

    it('uses catchall when no number and no item match — descriptor phrase ("Block of Parmigiano-Reggiano for grating")', () => {
      expect(parse('Block of Parmigiano-Reggiano for grating')).toMatchObject({
        kind: 'ingredient', itemId: CATCHALL_ID,
        variantText: 'Block of Parmigiano-Reggiano for grating',
      })
    })
  })
})

// ---------------------------------------------------------------------------
// Part resolution (item_part: derived parts like lemon zest, egg yolks)
// ---------------------------------------------------------------------------

// Use IDs outside the base items range (10–23, 99) to avoid collisions
const LEMON_ID        = 100
const EVOO_ID         = 101
const FLAT_PARSLEY_ID = 102
const CLOVES_SPICE_ID = 103
const FLOUR_ID        = 11   // reuse from items above
const GARLIC_ID       = 17   // reuse from items above

const parts = [
  { name: 'Lemon Zest',               ingredientSingularName: null,            itemId: LEMON_ID },
  { name: 'Lemon Juice',              ingredientSingularName: null,            itemId: LEMON_ID },
  { name: 'Egg Yolks',               ingredientSingularName: 'Egg Yolk',      itemId: 10 },
  { name: 'Garlic Cloves',           ingredientSingularName: 'Garlic Clove',  itemId: GARLIC_ID },
  { name: 'Fresh Flat Leaf Parsley Leaves', ingredientSingularName: null,     itemId: FLAT_PARSLEY_ID },
]

const itemsWithParts = [
  ...items,
  { id: LEMON_ID,         name: 'Lemons' },
  { id: EVOO_ID,          name: 'EVOO' },
  { id: FLAT_PARSLEY_ID,  name: 'Flat Leaf Parsley' },
  { id: CLOVES_SPICE_ID,  name: 'Cloves' },
]

const parseWithParts = (line: string) =>
  parseIngredientLine(line, units, itemsWithParts, parts, CATCHALL_ID)

describe('part resolution', () => {
  it('resolves derived part: "1 tbsp lemon zest" → Lemons, variantText set', () => {
    expect(parseWithParts('1 tbsp lemon zest')).toMatchObject({
      kind: 'ingredient', itemId: LEMON_ID, quantity: 1,
      variantText: 'Lemon zest',
    })
  })

  it('resolves derived part: "2 tbsp lemon juice" → Lemons', () => {
    expect(parseWithParts('2 tbsp lemon juice')).toMatchObject({
      kind: 'ingredient', itemId: LEMON_ID, quantity: 2,
    })
  })

  it('resolves plural form: "3 egg yolks" → Eggs, variantText set', () => {
    expect(parseWithParts('3 egg yolks')).toMatchObject({
      kind: 'ingredient', itemId: 10, count: 3,
      variantText: 'Egg yolks',
    })
  })

  it('resolves singular form via ingredientSingularName: "1 egg yolk" → Eggs', () => {
    expect(parseWithParts('1 egg yolk')).toMatchObject({
      kind: 'ingredient', itemId: 10, count: 1,
      variantText: 'Egg yolk',
    })
  })

  it('falls through to item matching when name not in parts', () => {
    expect(parseWithParts('2 cups flour')).toMatchObject({
      kind: 'ingredient', itemId: FLOUR_ID,
    })
  })

  it('resolves "8 garlic cloves" → Garlic (food-qualifier look-ahead: quantity=8, unit=clove)', () => {
    expect(parseWithParts('8 garlic cloves')).toMatchObject({
      kind: 'ingredient', itemId: GARLIC_ID, quantity: 8,
    })
  })

  it('resolves part with leading size word: "8 large garlic cloves" → Garlic, not Cloves spice', () => {
    expect(parseWithParts('8 large garlic cloves, smashed and chopped')).toMatchObject({
      kind: 'ingredient', itemId: GARLIC_ID, count: 8,
    })
  })

  it('part match preserves parenthetical in note — "1 bunch fresh flat-leaf parsley leaves coarsely chopped (about 2 cups when chopped)"', () => {
    expect(parseWithParts('1 bunch fresh flat-leaf parsley leaves coarsely chopped (about 2 cups when chopped)')).toMatchObject({
      kind: 'ingredient', itemId: FLAT_PARSLEY_ID,
      note: '(about 2 cups when chopped)',
    })
  })
})

describe('item name matching', () => {
  it('matches EVOO as a direct catalog item', () => {
    expect(parseWithParts('2 tbsp EVOO')).toMatchObject({
      kind: 'ingredient', itemId: EVOO_ID, quantity: 2,
      variantText: null,
    })
  })

  it('normalizes hyphens: "Flat-Leaf Parsley" matches item "Flat Leaf Parsley"', () => {
    expect(parseWithParts('1 bunch Flat-Leaf Parsley')).toMatchObject({
      kind: 'ingredient', itemId: FLAT_PARSLEY_ID,
    })
  })
})
