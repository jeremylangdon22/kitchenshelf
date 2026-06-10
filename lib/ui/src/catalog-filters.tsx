import type { TreeNode, Item } from './tree-utils'
import { filterTree, filterTreeByPredicate } from './tree-utils'

export type KindFilter = 'all' | 'food' | 'supply' | 'household'
export type ChefFilter = 'mine' | 'suppressed' | 'staples'

export const KIND_OPTIONS: { value: KindFilter; label: string }[] = [
  { value: 'all',       label: 'All' },
  { value: 'food',      label: 'Food' },
  { value: 'supply',    label: 'Supplies' },
  { value: 'household', label: 'Household items' },
]

export const CHEF_OPTIONS: { value: ChefFilter; label: string }[] = [
  { value: 'mine',       label: 'My items' },
  { value: 'suppressed', label: 'My suppressed' },
  { value: 'staples',    label: 'My pantry staples' },
]

export function filterCatalog(
  tree: TreeNode[],
  kindFilter: KindFilter,
  chefFilters: Set<ChefFilter>,
  search: string,
): TreeNode[] {
  let roots = kindFilter === 'all' ? tree : tree.filter(n => n.kind === kindFilter)
  if (chefFilters.size > 0) {
    roots = filterTreeByPredicate(roots, (item: Item) => {
      if (chefFilters.has('mine')       && item.chef_id !== null)       return true
      if (chefFilters.has('suppressed') && item.is_suppressed === true) return true
      if (chefFilters.has('staples')    && item.is_staple === true)     return true
      return false
    })
  }
  return filterTree(roots, search)
}

const kindCls = (active: boolean) =>
  `rounded px-3 py-1 text-xs font-medium transition-colors ${active ? 'bg-surface-inverse text-white' : 'text-ink-muted hover:text-ink'}`

const chefCls = (active: boolean) =>
  `rounded px-3 py-1 text-xs font-medium transition-colors ${active ? 'bg-accent-surface text-accent-ink-heavy' : 'text-ink-muted hover:text-ink'}`

export function CatalogFilterBar({
  kindFilter,
  onKindChange,
  chefFilters,
  onChefFilterToggle,
}: {
  kindFilter: KindFilter
  onKindChange: (k: KindFilter) => void
  chefFilters: Set<ChefFilter>
  onChefFilterToggle: (f: ChefFilter) => void
}) {
  return (
    <>
      <div className="flex items-center gap-1 rounded-lg border border-line p-0.5">
        {KIND_OPTIONS.map(opt => (
          <button key={opt.value} onClick={() => onKindChange(opt.value)} className={kindCls(kindFilter === opt.value)}>
            {opt.label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1 rounded-lg border border-line p-0.5">
        {CHEF_OPTIONS.map(opt => (
          <button key={opt.value} onClick={() => onChefFilterToggle(opt.value)} className={chefCls(chefFilters.has(opt.value))}>
            {opt.label}
          </button>
        ))}
      </div>
    </>
  )
}
