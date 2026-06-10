'use client'

import { useState, useRef, useEffect } from 'react'
export { type Item, type TreeNode, type CatalogItemLike, type CatalogSub, KIND_ORDER, buildTree, filterTree, filterToLeaves, filterTreeByPredicate, buildCatalogSubcategories } from './tree-utils'
import type { Item, TreeNode } from './tree-utils'

// Collect all suppressible (platform) leaf items from a node.
function collectPlatformLeaves(node: TreeNode): Item[] {
  if (node.children.length === 0) {
    if (!node.item || node.item.is_chef_owned) return []
    return [node.item]
  }
  return node.children.flatMap(child => collectPlatformLeaves(child))
}

export const inputCls = 'rounded border border-line px-2 py-0.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-ring'

export function InlineAddForm({
  catalogId, indent, onSave, onCancel, isPending, error,
}: {
  catalogId: number
  indent: number
  onSave: (catalogId: number, name: string) => void
  onCancel: () => void
  isPending: boolean
  error: string | null
}) {
  const [name, setName] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => { inputRef.current?.focus() }, [])

  return (
    <form
      onSubmit={e => { e.preventDefault(); if (name.trim()) onSave(catalogId, name.trim()) }}
      className="flex items-center gap-2 py-1.5 border-b border-line-subtle"
      style={{ paddingLeft: `${indent * 20 + 12}px` }}
    >
      <input ref={inputRef} required value={name} onChange={e => setName(e.target.value)}
        placeholder="Name" className={`${inputCls} flex-1 min-w-0`} data-1p-ignore autoComplete="off" />
      <button type="submit" disabled={isPending}
        className="text-xs font-medium text-ink hover:underline disabled:opacity-50">Save</button>
      <button type="button" onClick={onCancel} className="text-xs text-ink-subtle hover:underline">Cancel</button>
      {error && <span className="text-xs text-danger-ink">{error}</span>}
    </form>
  )
}

export type SharedProps = {
  search: string
  filterActive: boolean
  chefUid: string
  editingId: number | null
  editName: string
  setEditName: (v: string) => void
  editIngredientSingularName: string
  setEditIngredientSingularName: (v: string) => void
  onEdit: (item: Item) => void
  onEditSave: (item: Item) => void
  onEditCancel: () => void
  editPending: boolean
  addingToId: number | null
  onAdd: (catalogId: number) => void
  onAddSave: (catalogId: number, name: string) => void
  onAddCancel: () => void
  addPending: boolean
  addError: string | null
  onToggleSuppress: (item: Item, suppress: boolean) => void
  onToggleSuppressMany: (items: Item[], suppress: boolean) => void
  suppressPending: boolean
  onToggleStaple: (item: Item, isStaple: boolean) => void
  staplePending: boolean
  onDelete: (item: Item) => void
  deletePending: boolean
  deleteError: string | null
  deleteConflictRecipes?: { title: string; url: string }[] | null
  categories: TreeNode[]
  movingId: number | null
  onMoveToggle: (item: Item) => void
  moveCategory: number | null
  setMoveCategory: (id: number | null) => void
  moveSubcategory: number | null
  setMoveSubcategory: (id: number | null) => void
  movePending: boolean
}

export function ItemRow({
  item, indent, chefUid,
  onEdit, editingId, editName, setEditName,
  editIngredientSingularName, setEditIngredientSingularName,
  onSave, onCancel, isPending,
  onToggleSuppress, suppressPending,
  onToggleStaple, staplePending,
  onDelete, deletePending, deleteError, deleteConflictRecipes,
  categories, movingId, onMoveToggle,
  moveCategory, setMoveCategory, moveSubcategory, setMoveSubcategory,
}: {
  item: Item
  indent: number
  chefUid: string
  onEdit: (item: Item) => void
  editingId: number | null
  editName: string
  setEditName: (v: string) => void
  editIngredientSingularName: string
  setEditIngredientSingularName: (v: string) => void
  onSave: (item: Item) => void
  onCancel: () => void
  isPending: boolean
  onToggleSuppress: (item: Item, suppress: boolean) => void
  suppressPending: boolean
  onToggleStaple: (item: Item, isStaple: boolean) => void
  staplePending: boolean
  onDelete: (item: Item) => void
  deletePending: boolean
  deleteError: string | null
  deleteConflictRecipes?: { title: string; url: string }[] | null
  categories: TreeNode[]
  movingId: number | null
  onMoveToggle: (item: Item) => void
  moveCategory: number | null
  setMoveCategory: (id: number | null) => void
  moveSubcategory: number | null
  setMoveSubcategory: (id: number | null) => void
}) {
  const isEditing = editingId === item.id
  const suppressed = item.is_suppressed === true
  const [showIngredientNames, setShowIngredientNames] = useState(false)
  useEffect(() => {
    setShowIngredientNames(!!editIngredientSingularName)
  }, [editingId])

  return (
    <div className={`flex gap-3 py-1.5 border-b border-line-subtle text-sm ${isEditing ? 'items-start' : 'items-center'}`}
      style={{ paddingLeft: `${Math.max(0, indent - 1) * 20 + 12}px` }}>
      {isEditing ? (
        <div className="flex-1 flex flex-col gap-1.5 min-w-0">
          <input value={editName} onChange={e => setEditName(e.target.value)}
            placeholder="Name" disabled={item.is_seeded}
            className={`${inputCls} w-full ${item.is_seeded ? 'opacity-50 cursor-not-allowed' : ''}`}
            data-1p-ignore autoComplete="off" />
          {showIngredientNames ? (
            <div className="flex gap-2 items-center">
              <input value={editIngredientSingularName} onChange={e => setEditIngredientSingularName(e.target.value)}
                placeholder="Singular (e.g. Egg)"
                className={`${inputCls} flex-1 text-xs`} data-1p-ignore autoComplete="off" />
              <button type="button" onClick={() => setShowIngredientNames(false)}
                className="text-xs text-ink-faint hover:text-ink-muted shrink-0">−</button>
            </div>
          ) : (
            <button type="button" onClick={() => setShowIngredientNames(true)}
              className="text-xs text-ink-subtle hover:text-ink-secondary self-start">+ ingredient names</button>
          )}
          {movingId === item.id && (
            <div className="flex gap-2">
              <select
                value={moveCategory ?? ''}
                onChange={e => { setMoveCategory(Number(e.target.value) || null); setMoveSubcategory(null) }}
                className={`${inputCls} flex-1`}
              >
                <option value="">Category…</option>
                {categories.map(cat => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
              </select>
              <select
                value={moveSubcategory ?? ''}
                onChange={e => setMoveSubcategory(Number(e.target.value) || null)}
                disabled={!moveCategory}
                className={`${inputCls} flex-1 disabled:opacity-40`}
              >
                <option value="">Subcategory…</option>
                {(categories.find(c => c.id == moveCategory)?.children.filter(c => c.children.length > 0) ?? []).map(sub => (
                  <option key={sub.id} value={sub.id}>{sub.name}</option>
                ))}
              </select>
            </div>
          )}
          <div className="flex items-center gap-2">
            <button onClick={() => onSave(item)} disabled={isPending}
              className="text-xs font-medium text-ink hover:underline disabled:opacity-50">Save</button>
            <button onClick={onCancel} className="text-xs text-ink-subtle hover:underline">Cancel</button>
            {item.is_chef_owned && categories.length > 0 && (
              <button onClick={() => onMoveToggle(item)}
                className={`text-xs hover:text-ink ${movingId === item.id ? 'text-ink' : 'text-ink-subtle'}`}>
                Move to…
              </button>
            )}
            {!item.is_seeded && (
              <>
                <button onClick={() => onDelete(item)} disabled={deletePending}
                  className="text-xs text-danger-ink hover:text-red-700 disabled:opacity-50 ml-2">Delete</button>
                {deleteConflictRecipes && deleteConflictRecipes.length > 0 ? (
                  <div className="flex flex-col gap-0.5 ml-2">
                    <span className="text-xs text-danger-ink">Couldn't be deleted.</span>
                    <span className="text-xs text-ink-subtle">
                      Used in:{' '}
                      {deleteConflictRecipes.map((r, i) => (
                        <span key={r.url}>{i > 0 ? ', ' : ''}<a href={r.url} className="underline hover:text-ink">{r.title}</a></span>
                      ))}
                    </span>
                  </div>
                ) : deleteError ? (
                  <span className="text-xs text-danger-ink ml-1">{deleteError}</span>
                ) : null}
              </>
            )}
          </div>
        </div>
      ) : (
        <>
          {chefUid && (
            <button
              onClick={() => onToggleStaple(item, !item.is_staple)}
              disabled={staplePending}
              title={item.is_staple ? 'Remove from pantry staples' : 'Add to pantry staples'}
              className={`shrink-0 text-sm w-4 text-center disabled:opacity-50 ${item.is_staple ? 'text-accent hover:text-ink-subtle' : 'text-ink-faint hover:text-amber-400'}`}
            >★</button>
          )}
          <span className={`flex-1 ${suppressed ? 'line-through text-ink-faint' : item.chef_id !== null ? 'text-accent-ink' : 'text-ink'}`}>
            {item.name}
          </span>
          {item.chef_id && !item.is_chef_owned && (
            <span className="text-accent-ink text-xs font-medium">chef</span>
          )}
          {chefUid && !item.is_chef_owned ? (
            <button
              onClick={() => onToggleSuppress(item, !suppressed)}
              disabled={suppressPending}
              className={`text-xs disabled:opacity-50 ${suppressed ? 'text-accent-ink hover:text-ink' : 'text-ink-subtle hover:text-ink'}`}
            >
              {suppressed ? 'Unsuppress' : 'Suppress'}
            </button>
          ) : (
            <button onClick={() => onEdit(item)} className="text-xs text-accent hover:text-ink w-10 text-right">Edit</button>
          )}
        </>
      )}
    </div>
  )
}

function itemRowProps(props: SharedProps) {
  return {
    chefUid: props.chefUid,
    onEdit: props.onEdit,
    editingId: props.editingId,
    editName: props.editName,
    setEditName: props.setEditName,
    editIngredientSingularName: props.editIngredientSingularName,
    setEditIngredientSingularName: props.setEditIngredientSingularName,
    onSave: props.onEditSave,
    onCancel: props.onEditCancel,
    isPending: props.editPending,
    onToggleSuppress: props.onToggleSuppress,
    suppressPending: props.suppressPending,
    onToggleStaple: props.onToggleStaple,
    staplePending: props.staplePending,
    onDelete: props.onDelete,
    deletePending: props.deletePending,
    deleteError: props.deleteError,
    deleteConflictRecipes: props.deleteConflictRecipes,
    categories: props.categories,
    movingId: props.movingId,
    onMoveToggle: props.onMoveToggle,
    moveCategory: props.moveCategory,
    setMoveCategory: props.setMoveCategory,
    moveSubcategory: props.moveSubcategory,
    setMoveSubcategory: props.setMoveSubcategory,
  }
}

function SuppressAllButton({ node, chefUid, search, suppressPending, onToggleSuppressMany }: {
  node: TreeNode
  chefUid: string
  search: string
  suppressPending: boolean
  onToggleSuppressMany: SharedProps['onToggleSuppressMany']
}) {
  if (!chefUid) return null
  const leaves = collectPlatformLeaves(node)
  if (leaves.length === 0) return null
  const allSuppressed = leaves.every(i => i.is_suppressed === true)
  const label = search
    ? (allSuppressed ? `Unsuppress ${leaves.length}` : `Suppress ${leaves.length}`)
    : (allSuppressed ? 'Unsuppress all' : 'Suppress all')
  return (
    <button
      onClick={e => { e.stopPropagation(); onToggleSuppressMany(leaves, !allSuppressed) }}
      disabled={suppressPending}
      className={`text-xs disabled:opacity-50 ${allSuppressed ? 'text-accent-ink hover:text-ink' : 'text-ink-subtle hover:text-ink'}`}
    >
      {label}
    </button>
  )
}

export function SubcategorySection({ node, ...props }: { node: TreeNode } & SharedProps) {
  const [open, setOpen] = useState(false)
  const isOpen = open || !!props.search || props.filterActive

  return (
    <div>
      <div
        className="flex items-center gap-2 py-1.5 border-b border-line-subtle hover:bg-surface-subtle transition-colors cursor-pointer"
        style={{ paddingLeft: '20px' }}
        onClick={() => setOpen(v => !v)}
      >
        <span className="text-xs text-ink-faint">{isOpen ? '▼' : '▶'}</span>
        <span className="text-xs font-semibold text-ink-muted uppercase tracking-wide flex-1">{node.name}</span>
        <span className="text-xs text-ink-faint mr-1">{node.children.length}</span>
        <SuppressAllButton node={node} chefUid={props.chefUid} search={props.search} suppressPending={props.suppressPending} onToggleSuppressMany={props.onToggleSuppressMany} />
        <button
          onClick={e => { e.stopPropagation(); setOpen(true); props.onAdd(node.id) }}
          className="text-xs text-ink-subtle hover:text-ink px-2"
          title="Add item"
        >+</button>
      </div>
      {isOpen && (
        <>
          {node.children.map(leaf => leaf.item && (
            <ItemRow key={leaf.id} item={leaf.item} indent={2} {...itemRowProps(props)} />
          ))}
          {props.addingToId === node.id && (
            <InlineAddForm catalogId={node.id} indent={2}
              onSave={props.onAddSave} onCancel={props.onAddCancel}
              isPending={props.addPending} error={props.addError} />
          )}
        </>
      )}
    </div>
  )
}

export function CategorySection({ node, ...props }: { node: TreeNode } & SharedProps) {
  const [open, setOpen] = useState(false)
  const isOpen = open || !!props.search || props.filterActive

  return (
    <div className="mb-2">
      <div
        className="flex items-center gap-2 px-3 py-2 bg-surface-raised rounded-lg hover:bg-zinc-200 transition-colors cursor-pointer"
        onClick={() => setOpen(v => !v)}
      >
        <span className="text-xs text-ink-subtle">{isOpen ? '▼' : '▶'}</span>
        <span className="font-medium text-ink text-sm flex-1">{node.name}</span>
        <span className="text-xs text-ink-subtle">
          {node.children.reduce((n, sub) => n + (sub.children.length || 1), 0)} items
        </span>
        <SuppressAllButton node={node} chefUid={props.chefUid} search={props.search} suppressPending={props.suppressPending} onToggleSuppressMany={props.onToggleSuppressMany} />
        <button
          onClick={e => { e.stopPropagation(); setOpen(true); props.onAdd(node.id) }}
          className="text-xs text-ink-muted hover:text-ink px-1 ml-1"
          title="Add subcategory or item"
        >+</button>
      </div>
      {isOpen && (
        <div className="mt-1">
          {node.children.map(sub =>
            sub.children.length > 0 ? (
              <SubcategorySection key={sub.id} node={sub} {...props} />
            ) : sub.item ? (
              <ItemRow key={sub.id} item={sub.item} indent={1} {...itemRowProps(props)} />
            ) : null
          )}
          {props.addingToId === node.id && (
            <InlineAddForm catalogId={node.id} indent={1}
              onSave={props.onAddSave} onCancel={props.onAddCancel}
              isPending={props.addPending} error={props.addError} />
          )}
        </div>
      )}
    </div>
  )
}
