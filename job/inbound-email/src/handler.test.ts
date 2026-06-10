import { describe, it, expect } from 'vitest'
import { extractUrls } from './handler'

// Unit tests for pure functions — no DB or AWS needed

describe('extractUrls', () => {
  it('extracts a plain URL', () => {
    expect(extractUrls('Check out https://www.seriouseats.com/recipes/pasta'))
      .toEqual(['https://www.seriouseats.com/recipes/pasta'])
  })

  it('extracts multiple URLs', () => {
    const text = 'Try https://example.com/recipe1 and https://example.com/recipe2'
    expect(extractUrls(text)).toEqual([
      'https://example.com/recipe1',
      'https://example.com/recipe2',
    ])
  })

  it('deduplicates repeated URLs', () => {
    const text = 'https://example.com/recipe https://example.com/recipe'
    expect(extractUrls(text)).toEqual(['https://example.com/recipe'])
  })

  it('strips trailing punctuation', () => {
    expect(extractUrls('See https://example.com/recipe.')).toEqual(['https://example.com/recipe'])
    expect(extractUrls('See https://example.com/recipe!')).toEqual(['https://example.com/recipe'])
    expect(extractUrls('(https://example.com/recipe)')).toEqual(['https://example.com/recipe'])
  })

  it('returns empty array when no URLs present', () => {
    expect(extractUrls('Just some plain text, no links here.')).toEqual([])
  })
})
