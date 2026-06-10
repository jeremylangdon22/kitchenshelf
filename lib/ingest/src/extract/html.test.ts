import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { extractFromHtml } from './html'
import { joinContinuations } from './utils'

const fixture = (name: string) =>
  readFileSync(join(__dirname, '../../test/fixtures/reference/html', name), 'utf-8')

// ---------------------------------------------------------------------------
// joinContinuations
// ---------------------------------------------------------------------------

describe('joinContinuations', () => {
  it('joins next line when previous has unclosed paren', () => {
    expect(joinContinuations([
      '1 bunch parsley, coarsely chopped (about',
      '2 cups when chopped)',
    ])).toEqual(['1 bunch parsley, coarsely chopped (about 2 cups when chopped)'])
  })

  it('joins a line that starts with ( to the previous line', () => {
    expect(joinContinuations([
      '1 cup flour',
      '(sifted)',
    ])).toEqual(['1 cup flour (sifted)'])
  })

  it('does not join independent lines', () => {
    expect(joinContinuations([
      '1 cup flour',
      '2 eggs',
      '1 tsp salt',
    ])).toEqual(['1 cup flour', '2 eggs', '1 tsp salt'])
  })

  it('handles multiple fragments closing one paren', () => {
    expect(joinContinuations([
      'salt to taste (about',
      '1 tsp,',
      'or more)',
    ])).toEqual(['salt to taste (about 1 tsp, or more)'])
  })

  it('joins bare measurement line (no food name) with following ingredient name', () => {
    expect(joinContinuations([
      '1/4 c. (30 g.)',
      'all-purpose flour',
    ])).toEqual(['1/4 c. (30 g.) all-purpose flour'])
  })

  it('does not join bare measurement with another measurement line', () => {
    expect(joinContinuations([
      '1/4 c. (30 g.)',
      '1/2 tsp salt',
    ])).toEqual(['1/4 c. (30 g.)', '1/2 tsp salt'])
  })

  it('does not treat a complete ingredient as a bare measurement', () => {
    expect(joinContinuations([
      '1 cup chicken broth (or vegetable broth)',
      'salt to taste',
    ])).toEqual(['1 cup chicken broth (or vegetable broth)', 'salt to taste'])
  })
})

// ---------------------------------------------------------------------------
// NYT Cooking — JSON-LD schema.org/Recipe
// Structure: rich JSON-LD block with recipeIngredient and recipeInstructions.
// ---------------------------------------------------------------------------
describe('extractFromHtml — NYT Cooking (JSON-LD)', () => {
  const html = fixture('asparagus-tart-nytimes.html')

  it('extracts all 16 ingredient lines', () => {
    const { ingredients } = extractFromHtml(html)
    expect(ingredients).toHaveLength(16)
  })

  it('ingredient lines include expected entries', () => {
    const { ingredients } = extractFromHtml(html)
    expect(ingredients).toEqual(expect.arrayContaining([
      expect.stringContaining('goat cheese'),
      expect.stringContaining('tarragon'),
      expect.stringContaining('asparagus'),
      expect.stringContaining('puff pastry'),
      expect.stringContaining('Parmesan'),
      expect.stringContaining('crème fraîche'),
    ]))
  })

  it('extracts all 4 steps', () => {
    const { steps } = extractFromHtml(html)
    expect(steps).toHaveLength(4)
  })

  it('steps contain meaningful content', () => {
    const { steps } = extractFromHtml(html)
    expect(steps[0]).toMatch(/goat cheese|oven|crème fraîche/i)
    expect(steps[steps.length - 1]).toMatch(/serve|sprinkle|tarragon/i)
  })
})
