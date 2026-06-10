'use client'

import { useState, useMemo } from 'react'
import { trpc } from '../../../lib/trpc'
import { toRecipeSlug } from '../../../lib/recipe-slug'
import {
  type Item, type SharedProps, type TreeNode,
  buildTree,
  CategorySection, inputCls,
  type KindFilter, type ChefFilter,
  CatalogFilterBar, filterCatalog,
} from '@gourmise/ui'

const toTitleCase = (s: string) => s.replace(/\b\w/g, c => c.toUpperCase())

function SearchAddForm({ name, setName, categories, selectedCategory, setCategory, selectedSubcategory, setSubcategory, onSave, onCancel, isPending, error }: {
  name: string
  setName: (v: string) => void
  categories: TreeNode[]
  selectedCategory: number | null
  setCategory: (id: number | null) => void
  selectedSubcategory: number | null
  setSubcategory: (id: number | null) => void
  onSave: () => void
  onCancel: () => void
  isPending: boolean
  error: string | null
}) {
  const [catOpen, setCatOpen] = useState(true)
  const [subOpen, setSubOpen] = useState(false)
  const selectedCat = categories.find(c => c.id == selectedCategory)
  const subcategories = selectedCat?.children.filter(s => s.children.length > 0) ?? []
  const selectedSub = subcategories.find(s => s.id == selectedSubcategory)

  return (
    <div className="mt-2">
      <div className="mb-2">
        <div
          className="flex items-center gap-2 px-3 py-2 bg-surface-raised rounded-lg hover:bg-zinc-200 transition-colors cursor-pointer"
          onClick={() => setCatOpen(v => !v)}
        >
          <span className="text-xs text-ink-subtle">{catOpen ? '▼' : '▶'}</span>
          <span className={`font-medium text-sm flex-1 ${selectedCat ? 'text-ink' : 'text-ink-subtle'}`}>
            {selectedCat ? selectedCat.name : 'Choose category…'}
          </span>
        </div>
        {catOpen && (
          <div className="mt-1 border border-line-subtle rounded-lg overflow-hidden">
            {categories.map(cat => (
              <div key={cat.id}
                className="px-3 py-1.5 text-sm text-ink-secondary hover:bg-surface-subtle cursor-pointer"
                onClick={() => { setCategory(cat.id); setSubcategory(null); setCatOpen(false); setSubOpen(false) }}
              >{cat.name}</div>
            ))}
          </div>
        )}
      </div>

      {selectedCategory && (
        <div className="mb-1">
          <div
            className="flex items-center gap-2 py-1.5 border-b border-line-subtle hover:bg-surface-subtle transition-colors cursor-pointer"
            style={{ paddingLeft: '20px' }}
            onClick={() => setSubOpen(v => !v)}
          >
            <span className="text-xs text-ink-faint">{subOpen ? '▼' : '▶'}</span>
            <span className={`text-xs font-semibold uppercase tracking-wide flex-1 ${selectedSub ? 'text-ink-muted' : 'text-accent'}`}>
              {selectedSub ? selectedSub.name : 'Choose subcategory…'}
            </span>
          </div>
          {subOpen && (
            <div className="border border-line-subtle rounded-lg overflow-hidden mt-1" style={{ marginLeft: '20px' }}>
              {subcategories.map(sub => (
                <div key={sub.id}
                  className="px-3 py-1.5 text-xs text-ink-secondary font-semibold uppercase tracking-wide hover:bg-surface-subtle cursor-pointer"
                  onClick={() => { setSubcategory(sub.id); setSubOpen(false) }}
                >{sub.name}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {selectedSubcategory && (
        <form
          onSubmit={e => { e.preventDefault(); onSave() }}
          className="flex items-center gap-2 py-1.5 border-b border-line-subtle"
          style={{ paddingLeft: '52px' }}
        >
          <input value={name} onChange={e => setName(e.target.value)}
            placeholder="Item name" className={`${inputCls} flex-1 min-w-0`}
            data-1p-ignore autoComplete="off" />
          <button type="submit" disabled={!name.trim() || isPending}
            className="text-xs font-medium text-ink hover:underline disabled:opacity-50">Save</button>
          <button type="button" onClick={onCancel}
            className="text-xs text-ink-subtle hover:underline">Cancel</button>
          {error && <span className="text-xs text-danger-ink">{error}</span>}
        </form>
      )}
    </div>
  )
}

export default function CatalogPage() {
  const [kindFilter, setKindFilter]   = useState<KindFilter>('all')
  const [chefFilters, setChefFilters] = useState<Set<ChefFilter>>(new Set())
  const [search, setSearch]           = useState('')
  const [editingId, setEditingId]     = useState<number | null>(null)
  const [editName, setEditName]       = useState('')
  const [editIngredientSingularName, setEditIngredientSingularName] = useState('')
  const [addingToId, setAddingToId]   = useState<number | null>(null)
  const [movingId, setMovingId]       = useState<number | null>(null)
  const [moveCategory, setMoveCategory]     = useState<number | null>(null)
  const [moveSubcategory, setMoveSubcategory] = useState<number | null>(null)
  const [addFromSearch, setAddFromSearch]       = useState(false)
  const [addFromSearchName, setAddFromSearchName]           = useState('')
  const [addFromSearchCategory, setAddFromSearchCategory]   = useState<number | null>(null)
  const [addFromSearchSubcategory, setAddFromSearchSubcategory] = useState<number | null>(null)

  const { data: items, isLoading, error } =
    trpc.chef.listItems.useQuery(undefined, { retry: false })
  const utils = trpc.useUtils()
  const invalidate = () => utils.chef.listItems.invalidate()

  const suppress     = trpc.chef.setItemSuppression.useMutation({ onSuccess: invalidate })
  const suppressBulk = trpc.chef.setItemSuppressionBulk.useMutation({ onSuccess: invalidate })
  const staple       = trpc.chef.setItemStaple.useMutation({ onSuccess: invalidate })
  const create       = trpc.chef.createItem.useMutation({ onSuccess: () => { setAddingToId(null); invalidate() } })
  const update       = trpc.chef.updateItem.useMutation({ onSuccess: () => { setEditingId(null); setMovingId(null); setMoveCategory(null); setMoveSubcategory(null); invalidate() } })
  const [conflictRecipes, setConflictRecipes] = useState<{ title: string; url: string }[] | null>(null)
  const deleteItem   = trpc.chef.deleteItem.useMutation({
    onSuccess: (data) => {
      if (data.deleted) {
        setEditingId(null); setConflictRecipes(null); invalidate()
      } else {
        setConflictRecipes(data.recipes.map(r => ({
          title: r.title,
          url: `/recipes/${toRecipeSlug(r.title, r.external_uid)}`,
        })))
      }
    },
  })

  const tree = useMemo(() => buildTree((items ?? []) as Item[]), [items])

  const filtered = useMemo(
    () => filterCatalog(tree, kindFilter, chefFilters, search),
    [tree, kindFilter, chefFilters, search],
  )

  const filterActive = kindFilter !== 'all' || chefFilters.size > 0

  function toggleChefFilter(f: ChefFilter) {
    setChefFilters(prev => {
      const next = new Set(prev)
      if (next.has(f)) next.delete(f); else next.add(f)
      return next
    })
    setEditingId(null); setAddingToId(null)
  }

  const sharedProps: SharedProps = {
    search, filterActive, chefUid: 'me',
    editingId, editName, setEditName,
    editIngredientSingularName, setEditIngredientSingularName,
    onEdit: (item) => {
      setEditingId(item.id)
      setEditName(item.name)
      setEditIngredientSingularName(item.ingredient_singular_name ?? '')
      setMovingId(null); setMoveCategory(null); setMoveSubcategory(null)
      setConflictRecipes(null)
    },
    onEditSave: (item) => update.mutate({
      id: item.id,
      name: editName,
      ingredientSingularName: editIngredientSingularName.trim() || null,
    }),
    onEditCancel: () => { setEditingId(null); setMovingId(null); setMoveCategory(null); setMoveSubcategory(null); setConflictRecipes(null) },
    editPending: update.isPending,
    addingToId, onAdd: setAddingToId,
    onAddSave: (catalogId, name) => create.mutate({ name, catalogId }),
    onAddCancel: () => setAddingToId(null),
    addPending: create.isPending, addError: create.error?.message ?? null,
    onToggleSuppress: (item, doSuppress) => suppress.mutate({ itemId: item.id, suppress: doSuppress }),
    onToggleSuppressMany: (its, doSuppress) => suppressBulk.mutate({ itemIds: its.map(i => i.id), suppress: doSuppress }),
    suppressPending: suppress.isPending || suppressBulk.isPending,
    onToggleStaple: (item, isStaple) => staple.mutate({ itemId: item.id, isStaple }),
    staplePending: staple.isPending,
    onDelete: (item) => deleteItem.mutate({ id: item.id }),
    deletePending: deleteItem.isPending,
    deleteError: deleteItem.isError ? (deleteItem.error?.message ?? null) : null,
    deleteConflictRecipes: conflictRecipes,
    categories: tree,
    movingId, onMoveToggle: (item) => setMovingId(prev => prev === item.id ? null : item.id),
    moveCategory, setMoveCategory: (id) => { setMoveCategory(id); setMoveSubcategory(null) },
    moveSubcategory, setMoveSubcategory,
    movePending: update.isPending,
  }

  const emptyMsg = chefFilters.has('mine') ? 'No custom items.'
    : chefFilters.has('suppressed') ? 'No suppressed items.'
    : chefFilters.has('staples') ? 'No pantry staples.'
    : 'No items.'

  return (
    <div className="p-8 max-w-3xl">
      <div className="flex items-center gap-3 mb-3 flex-wrap">
        <h1 className="text-xl font-semibold text-ink">Catalog</h1>
        <CatalogFilterBar
          kindFilter={kindFilter}
          onKindChange={(k) => { setKindFilter(k); setEditingId(null); setAddingToId(null) }}
          chefFilters={chefFilters}
          onChefFilterToggle={toggleChefFilter}
        />
      </div>

      <input
        type="search"
        placeholder="Search catalog…"
        value={search}
        onChange={e => setSearch(e.target.value)}
        className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-ring w-full mb-4"
      />

      {error             && <p className="mb-4 text-sm text-danger-ink">{error.message}</p>}
      {update.error      && <p className="mb-2 text-sm text-danger-ink">{update.error.message}</p>}
      {suppress.error    && <p className="mb-2 text-sm text-danger-ink">{suppress.error.message}</p>}
      {staple.error      && <p className="mb-2 text-sm text-danger-ink">{staple.error.message}</p>}

      {isLoading ? (
        <p className="text-ink-subtle text-sm">Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="text-ink-subtle text-sm">{emptyMsg}</p>
      ) : (
        filtered.map(category => (
          <CategorySection key={category.id} node={category} {...sharedProps} />
        ))
      )}

      {search && !isLoading && (
        addFromSearch ? (
          <SearchAddForm
            name={addFromSearchName} setName={setAddFromSearchName}
            categories={tree}
            selectedCategory={addFromSearchCategory}
            setCategory={(id) => { setAddFromSearchCategory(id); setAddFromSearchSubcategory(null) }}
            selectedSubcategory={addFromSearchSubcategory}
            setSubcategory={setAddFromSearchSubcategory}
            onSave={() => {
              const catalogId = addFromSearchSubcategory ?? addFromSearchCategory
              if (!catalogId) return
              create.mutate({ name: toTitleCase(addFromSearchName.trim()), catalogId }, {
                onSuccess: () => {
                  setAddFromSearch(false)
                  setAddFromSearchName('')
                  setAddFromSearchCategory(null)
                  setAddFromSearchSubcategory(null)
                },
              })
            }}
            onCancel={() => { setAddFromSearch(false); setAddFromSearchName(''); setAddFromSearchCategory(null); setAddFromSearchSubcategory(null) }}
            isPending={create.isPending}
            error={create.error?.message ?? null}
          />
        ) : (
          <button
            onClick={() => { setAddFromSearch(true); setAddFromSearchName(toTitleCase(search)) }}
            className="mt-3 text-sm text-ink-subtle hover:text-ink"
          >+ {search}</button>
        )
      )}
    </div>
  )
}
