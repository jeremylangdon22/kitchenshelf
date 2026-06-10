import { describe, it, expect } from 'vitest'
import { toRecipeSlug, uidFromRecipeSlug } from './recipe-slug'

describe('toRecipeSlug', () => {
  it('slugifies a normal title', () => {
    expect(toRecipeSlug('Thai Inspired Chicken', 'i712htbg')).toBe('thai-inspired-chicken-i712htbg')
  })

  it('returns uid only when title is empty', () => {
    expect(toRecipeSlug('', 'i712htbg')).toBe('i712htbg')
  })

  it('strips special characters', () => {
    expect(toRecipeSlug("Rebecca's Bolognese & More!", 'i712htbg')).toBe('rebecca-s-bolognese-more-i712htbg')
  })

  it('collapses multiple separators', () => {
    expect(toRecipeSlug('Spam   ---   Eggs', 'i712htbg')).toBe('spam-eggs-i712htbg')
  })
})

describe('uidFromRecipeSlug', () => {
  it('extracts uid from a full slug', () => {
    expect(uidFromRecipeSlug('thai-inspired-chicken-i712htbg')).toBe('i712htbg')
  })

  it('returns uid when slug is uid only', () => {
    expect(uidFromRecipeSlug('i712htbg')).toBe('i712htbg')
  })

  it('round-trips with toRecipeSlug', () => {
    const uid = 'i712htbg'
    expect(uidFromRecipeSlug(toRecipeSlug('My Classic Bolognese', uid))).toBe(uid)
  })
})
