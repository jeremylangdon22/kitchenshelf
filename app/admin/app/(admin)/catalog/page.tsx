'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { trpc } from '../../../lib/trpc'
import {
  type Item, type SharedProps,
  buildTree, filterTree, filterToLeaves, filterTreeByPredicate,
  CategorySection,
} from '../_components/food-item-tree'

type Mode = 'platform' | 'chef' | 'suppression'

function ChefItemsView() {
  const [search, setSearch] = useState('')
  const [expandedKey, setExpandedKey] = useState<string | null>(null)

  const { data, isLoading, error } = trpc.admin.listChefItemUsage.useQuery()

  const filtered = useMemo(() => {
    if (!data) return []
    if (!search) return data
    const q = search.toLowerCase()
    return data.filter(item => item.name.toLowerCase().includes(q))
  }, [data, search])

  return (
    <>
      <input
        type="search"
        placeholder="Search chef food items…"
        value={search}
        onChange={e => setSearch(e.target.value)}
        className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-ring w-full mb-4"
      />

      {error && <p className="mb-4 text-xs text-danger-ink">{error.message}</p>}

      {isLoading ? (
        <p className="text-ink-subtle text-sm">Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="text-ink-subtle text-sm">No chef food items.</p>
      ) : (
        <div>
          {filtered.map(item => {
            const key = `${item.name}:${item.catalog_id ?? ''}`
            const breadcrumb = [item.catalog_parent_name, item.catalog_name].filter(Boolean).join(' › ')
            const isExpanded = expandedKey === key
            return (
              <div key={key} className="border-b border-line-subtle">
                <div
                  className="flex items-center gap-3 py-2 cursor-pointer hover:bg-surface-subtle"
                  onClick={() => setExpandedKey(isExpanded ? null : key)}
                >
                  <span className="text-xs font-medium text-ink-subtle w-6 text-right shrink-0">{item.chef_count}</span>
                  <span className="text-sm text-ink flex-1">{item.name}</span>
                  {breadcrumb && <span className="text-xs text-ink-subtle">{breadcrumb}</span>}
                  <span className="text-xs text-ink-faint">{isExpanded ? '▲' : '▼'}</span>
                </div>
                {isExpanded && (
                  <div className="pl-9 pb-2 flex flex-wrap gap-x-4 gap-y-1">
                    {item.chefs.map(chef => (
                      <Link
                        key={chef.external_uid}
                        href={`/chefs/${chef.external_uid}`}
                        className="text-xs text-imported-ink hover:underline"
                      >
                        @{chef.handle}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

function ChefSuppressionView() {
  const [search, setSearch] = useState('')
  const [expandedKey, setExpandedKey] = useState<string | null>(null)

  const { data, isLoading, error } = trpc.admin.listItemSuppressions.useQuery()

  const filtered = useMemo(() => {
    if (!data) return []
    if (!search) return data
    const q = search.toLowerCase()
    return data.filter(item => item.name.toLowerCase().includes(q))
  }, [data, search])

  return (
    <>
      <input
        type="search"
        placeholder="Search suppressed items…"
        value={search}
        onChange={e => setSearch(e.target.value)}
        className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-ring w-full mb-4"
      />

      {error && <p className="mb-4 text-xs text-danger-ink">{error.message}</p>}

      {isLoading ? (
        <p className="text-ink-subtle text-sm">Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="text-ink-subtle text-sm">No suppressed items.</p>
      ) : (
        <div>
          {filtered.map(item => {
            const key = `${item.name}:${item.catalog_id ?? ''}`
            const breadcrumb = [item.catalog_parent_name, item.catalog_name].filter(Boolean).join(' › ')
            const isExpanded = expandedKey === key
            return (
              <div key={key} className="border-b border-line-subtle">
                <div
                  className="flex items-center gap-3 py-2 cursor-pointer hover:bg-surface-subtle"
                  onClick={() => setExpandedKey(isExpanded ? null : key)}
                >
                  <span className="text-xs font-medium text-ink-subtle w-6 text-right shrink-0">{item.chef_count}</span>
                  <span className="text-sm text-ink flex-1">{item.name}</span>
                  {breadcrumb && <span className="text-xs text-ink-subtle">{breadcrumb}</span>}
                  <span className="text-xs text-ink-faint">{isExpanded ? '▲' : '▼'}</span>
                </div>
                {isExpanded && (
                  <div className="pl-9 pb-2 flex flex-wrap gap-x-4 gap-y-1">
                    {item.chefs.map(chef => (
                      <Link
                        key={chef.external_uid}
                        href={`/chefs/${chef.external_uid}`}
                        className="text-xs text-imported-ink hover:underline"
                      >
                        @{chef.handle}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

export default function CatalogPage() {
  const [mode, setMode]               = useState<Mode>('platform')
  const [search, setSearch]           = useState('')
  const [ingredientsOnly, setIngredientsOnly] = useState(false)
  const [editingId, setEditingId]     = useState<number | null>(null)
  const [editName, setEditName]       = useState('')
  const [editIngredientSingularName, setEditIngredientSingularName] = useState('')
  const [addingToId, setAddingToId]   = useState<number | null>(null)

  const utils = trpc.useUtils()
  const { data, isLoading, error: listError } = trpc.admin.listItems.useQuery(
    {},
    { retry: false, enabled: mode === 'platform' }
  )

  const create     = trpc.admin.createItem.useMutation({ onSuccess: () => { setAddingToId(null); utils.admin.listItems.invalidate() } })
  const update     = trpc.admin.updateItem.useMutation({ onSuccess: () => { setEditingId(null); utils.admin.listItems.invalidate() } })
  const deleteItem = trpc.admin.deleteItem.useMutation({ onSuccess: () => { setEditingId(null); utils.admin.listItems.invalidate() } })

  const tree = useMemo(() => buildTree((data ?? []) as Item[]), [data])
  const filtered = useMemo(() => {
    if (ingredientsOnly) {
      const leaves = filterToLeaves(tree)
      if (!search) return leaves
      const q = search.toLowerCase()
      return filterTreeByPredicate(leaves, item => item.name.toLowerCase().includes(q))
    }
    return filterTree(tree, search)
  }, [tree, ingredientsOnly, search])

  const sharedProps: SharedProps = {
    search, filterActive: false, chefUid: '',
    editingId, editName, setEditName,
    editIngredientSingularName, setEditIngredientSingularName,
    onEdit: (item) => {
      setEditingId(item.id)
      setEditName(item.name)
      setEditIngredientSingularName(item.ingredient_singular_name ?? '')
    },
    onEditSave: (item) => update.mutate({
      id: item.id,
      ...(!item.is_seeded && { name: editName }),
      ingredientSingularName: editIngredientSingularName.trim() || null,
    }),
    onEditCancel: () => setEditingId(null),
    editPending: update.isPending,
    addingToId, onAdd: setAddingToId,
    onAddSave: (catalogId, name) => create.mutate({ name, catalogId }),
    onAddCancel: () => setAddingToId(null),
    addPending: create.isPending, addError: create.error?.message ?? null,
    // suppress, staple, and move are chef-specific — not available in platform view
    onToggleSuppress: () => {},
    onToggleSuppressMany: () => {},
    suppressPending: false,
    onToggleStaple: () => {},
    staplePending: false,
    categories: [],
    movingId: null,
    onMoveToggle: () => {},
    moveCategory: null,
    setMoveCategory: () => {},
    moveSubcategory: null,
    setMoveSubcategory: () => {},
    movePending: false,
    onDelete: (item) => deleteItem.mutate({ id: item.id }),
    deletePending: deleteItem.isPending,
    deleteError: deleteItem.error?.message ?? null,
  }

  const tabCls = (active: boolean) =>
    `rounded px-3 py-1 text-xs font-medium transition-colors ${active ? 'bg-surface-inverse text-white' : 'text-ink-muted hover:text-ink'}`

  return (
    <div className="p-8 max-w-3xl">
      <div className="flex items-center gap-3 mb-4">
        <h1 className="text-xl font-semibold text-ink">Catalog</h1>
        <div className="flex items-center gap-1 rounded-lg border border-line p-0.5">
          <button onClick={() => setMode('platform')}    className={tabCls(mode === 'platform')}>Platform</button>
          <button onClick={() => setMode('chef')}        className={tabCls(mode === 'chef')}>Chef items</button>
          <button onClick={() => setMode('suppression')} className={tabCls(mode === 'suppression')}>Chef suppression</button>
        </div>
        {mode === 'platform' && (
          <label className="flex items-center gap-1.5 text-xs text-ink-muted cursor-pointer ml-auto">
            <input
              type="checkbox"
              checked={ingredientsOnly}
              onChange={e => setIngredientsOnly(e.target.checked)}
              className="rounded border-line-strong"
            />
            Ingredients only
          </label>
        )}
      </div>

      {mode === 'chef' ? (
        <ChefItemsView />
      ) : mode === 'suppression' ? (
        <ChefSuppressionView />
      ) : (
        <>
          {listError && <p className="mb-4 text-xs text-danger-ink">{listError.message}</p>}

          <input
            type="search"
            placeholder="Search food items…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-ring w-full mb-4"
          />

          {update.error && <p className="mb-4 text-sm text-danger-ink">{update.error.message}</p>}

          {isLoading ? (
            <p className="text-ink-subtle text-sm">Loading…</p>
          ) : (
            filtered.map(category => (
              <CategorySection key={category.id} node={category} {...sharedProps} />
            ))
          )}

          {!isLoading && filtered.length === 0 && (
            <p className="text-ink-subtle text-sm">No items found.</p>
          )}
        </>
      )}
    </div>
  )
}
