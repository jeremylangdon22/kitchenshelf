import { describe, it, expect } from 'vitest'
import { splitIngredientLabel, pickBoldForm } from './ingredient-label'

describe('splitIngredientLabel', () => {
  it('matches singular text against plural item name', () => {
    const parts = splitIngredientLabel('Yellow/Brown Onion sliced', 'Onions')
    expect(parts).toEqual(['Yellow/Brown ', 'Onion', ' sliced'])
  })

  it('matches plural text against plural item name', () => {
    const parts = splitIngredientLabel('caramelized Onions', 'Onions')
    expect(parts).toEqual(['caramelized ', 'Onions', ''])
  })

  it('matches plural text against singular item name', () => {
    const parts = splitIngredientLabel('fresh Lemons zested', 'Lemon')
    expect(parts).toEqual(['fresh ', 'Lemons', ' zested'])
  })

  it('matches singular text against singular item name', () => {
    const parts = splitIngredientLabel('roasted Garlic', 'Garlic')
    expect(parts).toEqual(['roasted ', 'Garlic', ''])
  })

  it('matches multi-word item name', () => {
    const parts = splitIngredientLabel('thinly sliced Red Onions', 'Red Onions')
    expect(parts).toEqual(['thinly sliced ', 'Red Onions', ''])
  })

  it('returns single-element array when no match', () => {
    const parts = splitIngredientLabel('chopped parsley', 'Onions')
    expect(parts).toHaveLength(1)
  })

  it('is case-insensitive', () => {
    const parts = splitIngredientLabel('1 cup chickpeas drained', 'Chickpeas')
    expect(parts).toEqual(['1 cup ', 'chickpeas', ' drained'])
  })
})

describe('pickBoldForm', () => {
  it('capitalises when no singular form defined', () => {
    expect(pickBoldForm('chickpeas', 'Chickpeas', null)).toBe('Chickpeas')
  })

  it('returns boldTarget for plural match', () => {
    expect(pickBoldForm('onions', 'Onions', 'Onion')).toBe('Onions')
  })

  it('returns boldTarget for exact-case plural match', () => {
    expect(pickBoldForm('Onions', 'Onions', 'Onion')).toBe('Onions')
  })

  it('returns singularTarget for singular match', () => {
    expect(pickBoldForm('onion', 'Onions', 'Onion')).toBe('Onion')
  })

  it('is case-insensitive when comparing matched to singularTarget', () => {
    expect(pickBoldForm('Onion', 'Onions', 'Onion')).toBe('Onion')
  })

  it('returns boldTarget when singularTarget equals boldTarget', () => {
    expect(pickBoldForm('Garlic', 'Garlic', 'Garlic')).toBe('Garlic')
  })
})
