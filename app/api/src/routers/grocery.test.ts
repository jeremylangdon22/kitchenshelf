import { describe, it, expect } from 'vitest'
import { formatIngredientQuantity, buildQuantityDisplay } from './grocery'


describe('formatIngredientQuantity', () => {
  it('count only', () => {
    expect(formatIngredientQuantity(3, null, null, null, null)).toBe('3')
  })

  it('quantity only', () => {
    expect(formatIngredientQuantity(null, 0.5, null, null, null)).toBe('½')
  })

  it('standalone modifier when all amounts are null', () => {
    expect(formatIngredientQuantity(null, null, null, null, 'large')).toBe('large')
  })

  it('all null returns null', () => {
    expect(formatIngredientQuantity(null, null, null, null, null)).toBeNull()
  })

  it('count + unit', () => {
    expect(formatIngredientQuantity(2, null, 'can', 'cans', null)).toBe('2 cans')
  })

  it('count + unit singular', () => {
    expect(formatIngredientQuantity(1, null, 'can', 'cans', null)).toBe('1 can')
  })

  it('count + modifier', () => {
    expect(formatIngredientQuantity(2, null, null, null, 'clove')).toBe('2 cloves')
  })

  it('count + modifier already plural', () => {
    expect(formatIngredientQuantity(2, null, null, null, 'cloves')).toBe('2 cloves')
  })

  it('count + modifier singular', () => {
    expect(formatIngredientQuantity(1, null, null, null, 'clove')).toBe('1 clove')
  })

  it('count + quantity + unit + modifier', () => {
    // modifier is pluralized to match count; unit stays singular for the quantity
    expect(formatIngredientQuantity(2, 0.5, 'cup', 'cups', 'zest')).toBe('2 ½ cup zests')
  })

  it('quantity + unit, no modifier', () => {
    expect(formatIngredientQuantity(null, 0.5, 'cup', 'cups', null)).toBe('½ cup')
  })

  it('quantity + unit + modifier (the fixed case)', () => {
    expect(formatIngredientQuantity(null, 0.5, 'cup', 'cups', 'zest')).toBe('½ cup zest')
  })

  it('quantity + unit plural', () => {
    expect(formatIngredientQuantity(null, 2, 'cup', 'cups', null)).toBe('2 cups')
  })

  it('formats fractions correctly', () => {
    expect(formatIngredientQuantity(null, 0.25, 'cup', 'cups', null)).toBe('¼ cup')
    expect(formatIngredientQuantity(null, 1/3, 'cup', 'cups', null)).toBe('⅓ cup')
    expect(formatIngredientQuantity(null, 0.75, 'cup', 'cups', null)).toBe('¾ cup')
  })

  it('whole + fraction', () => {
    expect(formatIngredientQuantity(null, 1.5, 'cup', 'cups', null)).toBe('1½ cups')
  })
})

describe('buildQuantityDisplay', () => {
  it('passes through formatIngredientQuantity unchanged', () => {
    expect(buildQuantityDisplay(null, 0.5, 'cup', 'cups', null)).toBe('½ cup')
    expect(buildQuantityDisplay(2, null, null, null, 'clove')).toBe('2 cloves')
    expect(buildQuantityDisplay(null, null, null, null, null)).toBeNull()
  })
})
