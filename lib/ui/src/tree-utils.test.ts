import { describe, it, expect } from 'vitest'
import { buildTree, KIND_ORDER, filterTree, filterTreeByPredicate, type Item } from './tree-utils'

function makeItem(overrides: Partial<Item> & { id: number; name: string; kind: string }): Item {
  return {
    catalog_id: 1,
    catalog_name: 'Misc',
    catalog_parent_name: 'Food',
    is_seeded: true,
    chef_id: null,
    chef_external_uid: null,
    created_at: '2024-01-01',
    is_suppressed: null,
    is_chef_owned: false,
    is_staple: null,
    low_level: null,
    ingredient_singular_name: null,
    ...overrides,
  }
}

describe('KIND_ORDER', () => {
  it('orders food before supply before household', () => {
    expect(KIND_ORDER.food).toBeLessThan(KIND_ORDER.supply)
    expect(KIND_ORDER.supply).toBeLessThan(KIND_ORDER.household)
  })
})

describe('buildTree — root sort order', () => {
  it('puts food roots before supply roots before household roots', () => {
    const items: Item[] = [
      makeItem({ id: 1, name: 'Bleach',       kind: 'household', catalog_id: 10, catalog_name: 'Cleaners', catalog_parent_name: 'Household' }),
      makeItem({ id: 2, name: 'Paper Towels', kind: 'supply',    catalog_id: 20, catalog_name: 'Paper',    catalog_parent_name: 'Supplies' }),
      makeItem({ id: 3, name: 'Milk',         kind: 'food',      catalog_id: 30, catalog_name: 'Dairy',    catalog_parent_name: 'Dairy' }),
    ]
    const roots = buildTree(items)
    expect(roots.map(r => r.kind)).toEqual(['food', 'supply', 'household'])
  })

  it('sorts alphabetically within the same kind', () => {
    const items: Item[] = [
      makeItem({ id: 1, name: 'Beef',   kind: 'food', catalog_id: 10, catalog_name: 'Red Meat', catalog_parent_name: 'Meat' }),
      makeItem({ id: 2, name: 'Butter', kind: 'food', catalog_id: 20, catalog_name: 'Fats',     catalog_parent_name: 'Dairy' }),
      makeItem({ id: 3, name: 'Apple',  kind: 'food', catalog_id: 30, catalog_name: 'Fruit',    catalog_parent_name: 'Produce' }),
    ]
    const roots = buildTree(items)
    expect(roots.map(r => r.name)).toEqual(['Dairy', 'Meat', 'Produce'])
  })

  it('groups items into subcategories under their category', () => {
    const items: Item[] = [
      makeItem({ id: 1, name: 'Butter', kind: 'food', catalog_id: 10, catalog_name: 'Dairy', catalog_parent_name: 'Food' }),
      makeItem({ id: 2, name: 'Milk',   kind: 'food', catalog_id: 10, catalog_name: 'Dairy', catalog_parent_name: 'Food' }),
    ]
    const roots = buildTree(items)
    expect(roots).toHaveLength(1)
    expect(roots[0].name).toBe('Food')
    expect(roots[0].children).toHaveLength(1)
    expect(roots[0].children[0].name).toBe('Dairy')
    expect(roots[0].children[0].children.map(c => c.name)).toEqual(expect.arrayContaining(['Butter', 'Milk']))
  })
})

describe('filterTree', () => {
  it('returns all nodes when search is empty', () => {
    const items: Item[] = [
      makeItem({ id: 1, name: 'Butter', kind: 'food', catalog_id: 10, catalog_name: 'Dairy', catalog_parent_name: 'Food' }),
      makeItem({ id: 2, name: 'Milk',   kind: 'food', catalog_id: 10, catalog_name: 'Dairy', catalog_parent_name: 'Food' }),
    ]
    const roots = buildTree(items)
    expect(filterTree(roots, '')).toHaveLength(1)
  })

  it('filters to matching leaf items', () => {
    const items: Item[] = [
      makeItem({ id: 1, name: 'Butter', kind: 'food', catalog_id: 10, catalog_name: 'Dairy', catalog_parent_name: 'Food' }),
      makeItem({ id: 2, name: 'Milk',   kind: 'food', catalog_id: 10, catalog_name: 'Dairy', catalog_parent_name: 'Food' }),
    ]
    const roots = buildTree(items)
    const result = filterTree(roots, 'butter')
    expect(result[0].children[0].children.map(c => c.name)).toEqual(['Butter'])
  })
})

describe('filterTreeByPredicate', () => {
  it('keeps only leaves matching the predicate', () => {
    const items: Item[] = [
      makeItem({ id: 1, name: 'Butter', kind: 'food', catalog_id: 10, catalog_name: 'Dairy', catalog_parent_name: 'Food', is_staple: true }),
      makeItem({ id: 2, name: 'Milk',   kind: 'food', catalog_id: 10, catalog_name: 'Dairy', catalog_parent_name: 'Food', is_staple: false }),
    ]
    const roots = buildTree(items)
    const result = filterTreeByPredicate(roots, i => i.is_staple === true)
    expect(result[0].children[0].children.map(c => c.name)).toEqual(['Butter'])
  })
})
