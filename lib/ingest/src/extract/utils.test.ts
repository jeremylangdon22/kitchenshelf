import { describe, it, expect } from 'vitest'
import { joinContinuations } from './utils'

describe('joinContinuations', () => {
  it('passes through lines with no join signals', () => {
    expect(joinContinuations([
      '2 cups flour',
      '1 tsp salt',
      '3 eggs',
    ])).toEqual([
      '2 cups flour',
      '1 tsp salt',
      '3 eggs',
    ])
  })

  it('joins unclosed paren', () => {
    expect(joinContinuations([
      '1/4 c. (30 g.',
      ') sugar',
    ])).toEqual(['1/4 c. (30 g. ) sugar'])
  })

  it('joins line starting with open paren', () => {
    expect(joinContinuations([
      '2 tbsp olive oil',
      '(or vegetable oil)',
    ])).toEqual(['2 tbsp olive oil (or vegetable oil)'])
  })

  it('joins bare measurement followed by food name', () => {
    expect(joinContinuations([
      '1/4 c. (30 g.)',
      'all-purpose flour',
    ])).toEqual(['1/4 c. (30 g.) all-purpose flour'])
  })

  it('does not join bare measurement when next line starts with a quantity', () => {
    expect(joinContinuations([
      '1/4 c. (30 g.)',
      '2 eggs',
    ])).toEqual([
      '1/4 c. (30 g.)',
      '2 eggs',
    ])
  })

  // Signal 4: dangling connector
  it('joins when previous line ends with dangling "and"', () => {
    expect(joinContinuations([
      '8 large garlic cloves, smashed and',
      'chopped',
    ])).toEqual(['8 large garlic cloves, smashed and chopped'])
  })

  it('joins when previous line ends with dangling "or"', () => {
    expect(joinContinuations([
      '1 tbsp butter or',
      'olive oil',
    ])).toEqual(['1 tbsp butter or olive oil'])
  })

  it('joins when previous line ends with dangling "plus"', () => {
    expect(joinContinuations([
      '1/3 cup chopped fresh parsley, plus',
      'more for serving',
    ])).toEqual(['1/3 cup chopped fresh parsley, plus more for serving'])
  })

  it('does not join dangling "or" when next line starts with a quantity', () => {
    expect(joinContinuations([
      '1 lb chicken or',
      '2 lbs pork',
    ])).toEqual([
      '1 lb chicken or',
      '2 lbs pork',
    ])
  })

  // Signal 5: lowercase word continuation (mid-food-name wrap)
  it('joins when previous line ends with a letter and next starts lowercase', () => {
    expect(joinContinuations([
      '2 (15 oz) cans cannellini',
      'beans, rinsed',
    ])).toEqual(['2 (15 oz) cans cannellini beans, rinsed'])
  })

  it('joins multi-word food name split across lines', () => {
    expect(joinContinuations([
      '2 lbs boneless, skinless',
      'chicken thighs',
    ])).toEqual(['2 lbs boneless, skinless chicken thighs'])
  })

  it('does not join lowercase continuation when next line starts with a quantity', () => {
    expect(joinContinuations([
      '1 cup chicken',
      '2 eggs',
    ])).toEqual([
      '1 cup chicken',
      '2 eggs',
    ])
  })

  it('does not merge adjacent quantity-less ingredients', () => {
    expect(joinContinuations([
      'kosher salt',
      'freshly ground black pepper',
    ])).toEqual([
      'kosher salt',
      'freshly ground black pepper',
    ])
  })

  // Signal 6: range quantity "to" split ("1½ to" / "2 pounds …")
  it('joins "to" range quantity split across lines', () => {
    expect(joinContinuations([
      '1½ to',
      '2 pounds boneless, skinless chicken thighs',
    ])).toEqual(['1½ to 2 pounds boneless, skinless chicken thighs'])
  })

  it('does not join "to" when not preceded by a digit or fraction', () => {
    expect(joinContinuations([
      '1 tsp soy sauce, add to',
      '2 cups water',
    ])).toEqual([
      '1 tsp soy sauce, add to',
      '2 cups water',
    ])
  })

  // Signal 7: range quantity dash split ("1½–" / "2 pounds …")
  it('joins en-dash range quantity split across lines', () => {
    expect(joinContinuations([
      '1½–',
      '2 pounds chicken thighs',
    ])).toEqual(['1½– 2 pounds chicken thighs'])
  })

  it('joins hyphen range quantity split across lines', () => {
    expect(joinContinuations([
      '1-',
      '2 cups flour',
    ])).toEqual(['1- 2 cups flour'])
  })

  it('does not join dash at end of non-quantity line', () => {
    expect(joinContinuations([
      'store-bought',
      '2 cups broth',
    ])).toEqual([
      'store-bought',
      '2 cups broth',
    ])
  })

  // Signal 8: hyphenated compound word wrap
  it('joins when previous line ends with a hyphenated compound word', () => {
    expect(joinContinuations([
      'Homemade or store-bought',
      'croutons, for topping',
    ])).toEqual(['Homemade or store-bought croutons, for topping'])
  })

  it('joins mid-ingredient hyphenated wrap', () => {
    expect(joinContinuations([
      '1 cup self-rising',
      'flour',
    ])).toEqual(['1 cup self-rising flour'])
  })

  it('does not join hyphenated wrap when next line starts with a quantity', () => {
    expect(joinContinuations([
      'store-bought',
      '2 cups broth',
    ])).toEqual([
      'store-bought',
      '2 cups broth',
    ])
  })

  it('does not join hyphenated wrap when next line starts uppercase', () => {
    expect(joinContinuations([
      'Homemade or store-bought',
      'For the topping:',
    ])).toEqual([
      'Homemade or store-bought',
      'For the topping:',
    ])
  })

  it('joins chained Signal 8 hyphenated wrap across multiple lines', () => {
    expect(joinContinuations([
      '1 cup whole-wheat',
      'all-purpose',
      'flour',
    ])).toEqual(['1 cup whole-wheat all-purpose flour'])
  })

  it('joining a trailing hyphenated modifier with a lowercase next ingredient is a known edge case', () => {
    // "Olive oil, extra-virgin" ends in a hyphenated word and Signal 8 fires — this is
    // a known limitation: two adjacent quantity-less items may merge if the first happens
    // to end in a hyphenated modifier.
    expect(joinContinuations([
      'Olive oil, extra-virgin',
      'kosher salt',
    ])).toEqual(['Olive oil, extra-virgin kosher salt'])
  })

  it('chains multiple continuations', () => {
    expect(joinContinuations([
      '2 (15 oz) cans cannellini',
      'beans, rinsed and',
      'drained',
    ])).toEqual(['2 (15 oz) cans cannellini beans, rinsed and drained'])
  })
})
