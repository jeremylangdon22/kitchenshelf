'use client'

import { useState, useMemo } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { trpc } from '../../../lib/trpc'
import {
  type Item, type SharedProps,
  buildTree,
  CategorySection,
  type KindFilter, type ChefFilter,
  CatalogFilterBar, filterCatalog,
} from './food-item-tree'

type ChefEvent = {
  id: number
  event_type: string
  metadata: Record<string, unknown> | null
  created_at: string
}

function isVerboseOnly(type: string, metadata: Record<string, unknown> | null): boolean {
  if (metadata?.actor === 'admin') return false
  if (type === 'item_suppression_set') return true
  if (type === 'recipe_edited') return true
  if (type === 'item_low_level_set') return true
  if (type === 'grocery_item_added') return true
  if (type === 'grocery_item_removed') return true
  return false
}

const EVENT_CATEGORY: Record<string, string> = {
  account_created:      'Auth',
  logged_in:            'Auth',
  logged_out:           'Auth',
  item_created:         'Food',
  item_updated:         'Food',
  item_deleted:         'Food',
  item_staple_set:      'Pantry',
  item_low_level_set:   'Pantry',
  item_suppression_set: 'Food',
  chef_setting_set:     'Settings',
  reference_saved:      'Reference',
  reference_deleted:    'Reference',
  recipe_created:       'Recipe',
  recipe_updated:       'Recipe',
  recipe_deleted:       'Recipe',
  recipe_edited:        'Recipe',
  grocery_item_added:   'Grocery',
  grocery_item_removed: 'Grocery',
  grocery_recipe_added: 'Grocery',
}

const EVENT_ACTION: Record<string, string> = {
  account_created:      'Account created',
  logged_in:            'Logged in',
  logged_out:           'Logged out',
  item_created:         'Added',
  item_updated:         'Updated',
  item_deleted:         'Deleted',
  item_staple_set:      'Staple set',
  item_low_level_set:   'Level set',
  item_suppression_set: 'Suppression set',
  chef_setting_set:     'Setting changed',
  reference_saved:      'Saved',
  reference_deleted:    'Deleted',
  recipe_created:       'Created',
  recipe_updated:       'Updated',
  recipe_deleted:       'Deleted',
  recipe_edited:        'Edited',
  grocery_item_added:   'Item added',
  grocery_item_removed: 'Item removed',
  grocery_recipe_added: 'Recipe added',
}

function actorSuffix(metadata: Record<string, unknown> | null): string {
  if (metadata?.actor === 'admin') return ` · via admin (${metadata.admin_handle ?? 'unknown'})`
  return ''
}

function eventMeta(type: string, metadata: Record<string, unknown> | null): string {
  if (!metadata) return ''
  const actor = actorSuffix(metadata)
  if (type === 'item_suppression_set') {
    if (metadata.count != null) return `${metadata.count} items — ${metadata.suppressed ? 'suppressed' : 'unsuppressed'}${actor}`
    if (metadata.name) return `${metadata.name} — ${metadata.suppressed ? 'suppressed' : 'unsuppressed'}${actor}`
    return actor.trimStart()
  }
  if (type === 'chef_setting_set') {
    return `${metadata.key}: ${metadata.value}${actor}`
  }
  if (type === 'recipe_edited') {
    const title = (metadata.title ?? '') as string
    const action = (metadata.action ?? '') as string
    return title ? `${title} — ${action}${actor}` : `${action}${actor}`
  }
  if (type.startsWith('reference_')) {
    const label = (metadata.title ?? metadata.url ?? '') as string
    return label ? `${label}${actor}` : actor.trimStart()
  }
  if (type.startsWith('item_') || type.startsWith('recipe_')) {
    const label = (metadata.name ?? metadata.title ?? '') as string
    if (type === 'item_staple_set') return label ? `${label} — ${metadata.is_staple ? 'staple' : 'not staple'}${actor}` : actor.trimStart()
    if (type === 'item_low_level_set') return label ? `${label} — ${metadata.level}${actor}` : actor.trimStart()
    return label ? `${label}${actor}` : actor.trimStart()
  }
  return actor.trimStart()
}

export function ChefDetailContent() {
  const { uid } = useParams<{ uid: string }>()
  const utils = trpc.useUtils()

  const [kindFilter, setKindFilter]   = useState<KindFilter>('all')
  const [chefFilters, setChefFilters] = useState<Set<ChefFilter>>(new Set())
  const [search, setSearch]           = useState('')
  const [editingId, setEditingId]     = useState<number | null>(null)
  const [editName, setEditName]       = useState('')
  const [editIngredientSingularName, setEditIngredientSingularName] = useState('')
  const [addingToId, setAddingToId]   = useState<number | null>(null)

  const { data: chef, isLoading: chefLoading } = trpc.admin.getChef.useQuery({ externalUid: uid })

  const { data: foodItems, isLoading: itemsLoading, error: itemsError } =
    trpc.admin.listItems.useQuery({ chefExternalUid: uid }, { retry: false })

  const { data: events, isLoading: eventsLoading } =
    trpc.admin.listChefEvents.useQuery({ externalUid: uid })

  const create       = trpc.admin.createItem.useMutation({ onSuccess: () => { setAddingToId(null); utils.admin.listItems.invalidate({ chefExternalUid: uid }) } })
  const update       = trpc.admin.updateItem.useMutation({ onSuccess: () => { setEditingId(null); utils.admin.listItems.invalidate({ chefExternalUid: uid }) } })
  const suppress     = trpc.admin.setItemSuppression.useMutation({ onSuccess: () => utils.admin.listItems.invalidate({ chefExternalUid: uid }) })
  const suppressBulk = trpc.admin.setItemSuppressionBulk.useMutation({ onSuccess: () => utils.admin.listItems.invalidate({ chefExternalUid: uid }) })
  const deleteItem   = trpc.admin.deleteItem.useMutation({ onSuccess: () => { setEditingId(null); utils.admin.listItems.invalidate({ chefExternalUid: uid }) } })
  const setSetting   = trpc.admin.setChefSetting.useMutation({ onSuccess: () => utils.admin.getChef.invalidate({ externalUid: uid }) })

  const tree = useMemo(() => buildTree((foodItems ?? []) as Item[]), [foodItems])

  const filtered = useMemo(
    () => filterCatalog(tree, kindFilter, chefFilters, search),
    [tree, kindFilter, chefFilters, search],
  )

  function toggleChefFilter(f: ChefFilter) {
    setChefFilters(prev => {
      const next = new Set(prev)
      if (next.has(f)) next.delete(f); else next.add(f)
      return next
    })
    setEditingId(null); setAddingToId(null)
  }

  const sharedProps: SharedProps = {
    search, filterActive: kindFilter !== 'all' || chefFilters.size > 0, chefUid: uid,
    editingId, editName, setEditName,
    editIngredientSingularName, setEditIngredientSingularName,
    onEdit: (item) => {
      setEditingId(item.id)
      setEditName(item.name)
      setEditIngredientSingularName(item.ingredient_singular_name ?? '')
    },
    onEditSave: (item) => update.mutate({
      id: item.id, chefExternalUid: uid,
      ...(!item.is_seeded && { name: editName }),
      ingredientSingularName: editIngredientSingularName.trim() || null,
    }),
    onEditCancel: () => setEditingId(null),
    editPending: update.isPending,
    addingToId, onAdd: setAddingToId,
    onAddSave: (catalogId, name) => create.mutate({ name, catalogId, chefExternalUid: uid }),
    onAddCancel: () => setAddingToId(null),
    addPending: create.isPending, addError: create.error?.message ?? null,
    onToggleSuppress: (item, doSuppress) => suppress.mutate({ chefExternalUid: uid, itemId: item.id, suppress: doSuppress }),
    onToggleSuppressMany: (its, doSuppress) => suppressBulk.mutate({ chefExternalUid: uid, itemIds: its.map(i => i.id), suppress: doSuppress }),
    suppressPending: suppress.isPending || suppressBulk.isPending,
    // staple and move are not available in the admin catalog view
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

  if (chefLoading) return <div className="p-8 text-ink-subtle text-sm">Loading…</div>
  if (!chef) return <div className="p-8 text-danger-ink text-sm">Chef not found.</div>

  const displayName = [chef.first_name, chef.last_name].filter(Boolean).join(' ') || chef.handle

  const emptyMsg = chefFilters.has('mine') ? 'No custom items.'
    : chefFilters.has('suppressed') ? 'No suppressed items.'
    : chefFilters.has('staples') ? 'No pantry staples.'
    : 'No items.'

  return (
    <div className="p-8 max-w-3xl">
      {/* Header */}
      <div className="mb-6">
        <Link href="/chefs" className="text-xs text-ink-subtle hover:text-ink mb-3 inline-block">
          ← Chefs
        </Link>
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-semibold text-ink">{displayName}</h1>
          <span className="text-sm text-ink-subtle">@{chef.handle}</span>
          {chef.is_admin
            ? <span className="text-xs font-medium text-ink-muted bg-surface-raised rounded px-1.5 py-0.5">admin</span>
            : <span className="text-xs text-ink-subtle">chef</span>}
          {chef.is_deleted && <span className="text-xs text-danger-ink">deleted</span>}
        </div>
        <div className="mt-1 flex items-center gap-4 text-xs text-ink-subtle">
          <span>{chef.email_address}</span>
          <span>Joined {new Date(chef.created_at).toLocaleDateString()}</span>
        </div>
      </div>

      {/* Food items */}
      <div className="mb-10">
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <h2 className="text-xl font-semibold text-ink">Catalog</h2>
          <CatalogFilterBar
            kindFilter={kindFilter}
            onKindChange={(k) => { setKindFilter(k); setEditingId(null); setAddingToId(null) }}
            chefFilters={chefFilters}
            onChefFilterToggle={toggleChefFilter}
          />
        </div>

        <input
          type="search"
          placeholder="Search food items…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-ring w-full mb-4"
        />

        {itemsError    && <p className="mb-4 text-sm text-danger-ink">{itemsError.message}</p>}
        {update.error  && <p className="mb-2 text-sm text-danger-ink">{update.error.message}</p>}
        {suppress.error && <p className="mb-2 text-sm text-danger-ink">{suppress.error.message}</p>}

        {itemsLoading ? (
          <p className="text-ink-subtle text-sm">Loading…</p>
        ) : filtered.length === 0 ? (
          <p className="text-ink-subtle text-sm">{emptyMsg}</p>
        ) : (
          filtered.map(category => (
            <CategorySection key={category.id} node={category} {...sharedProps} />
          ))
        )}
      </div>

      {/* Settings */}
      <div className="mb-10">
        <h2 className="text-sm font-semibold text-ink mb-4">Settings</h2>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-ink-muted w-24 shrink-0">Log level</span>
          {(['normal', 'verbose'] as const).map(level => {
            const active = (chef?.settings?.log_level ?? 'normal') === level
            return (
              <button
                key={level}
                onClick={() => setSetting.mutate({ externalUid: uid, key: 'log_level', value: level })}
                disabled={active || setSetting.isPending}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  active ? 'bg-surface-inverse text-white' : 'bg-surface-raised text-ink-secondary hover:bg-zinc-200'
                }`}
              >
                {level.charAt(0).toUpperCase() + level.slice(1)}
              </button>
            )
          })}
        </div>
        <div className="flex items-center gap-3 text-sm mt-3">
          <span className="text-ink-muted w-24 shrink-0">Dominant hand</span>
          {(['right', 'left'] as const).map(hand => {
            const active = (chef?.settings?.dominant_hand ?? 'right') === hand
            return (
              <button
                key={hand}
                onClick={() => setSetting.mutate({ externalUid: uid, key: 'dominant_hand', value: hand })}
                disabled={active || setSetting.isPending}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  active ? 'bg-surface-inverse text-white' : 'bg-surface-raised text-ink-secondary hover:bg-zinc-200'
                }`}
              >
                {hand.charAt(0).toUpperCase() + hand.slice(1)}
              </button>
            )
          })}
        </div>
      </div>

      {/* Event log */}
      <div>
        <h2 className="text-sm font-semibold text-ink mb-4">Activity</h2>
        {eventsLoading ? (
          <p className="text-ink-subtle text-sm">Loading…</p>
        ) : !events?.length ? (
          <p className="text-ink-subtle text-sm">No activity yet.</p>
        ) : (
          <div>
            {(events as ChefEvent[]).map(event => {
              const meta = eventMeta(event.event_type, event.metadata)
              return (
                <div key={event.id} className="flex items-start gap-4 py-2 border-b border-line-subtle text-sm">
                  <span className="text-ink-subtle whitespace-nowrap text-xs pt-0.5 w-36 shrink-0">
                    {new Date(event.created_at).toLocaleString()}
                  </span>
                  <span className="text-ink-subtle whitespace-nowrap text-xs pt-0.5 w-16 shrink-0">
                    {EVENT_CATEGORY[event.event_type] ?? '—'}
                  </span>
                  <span className="text-ink flex-1 text-xs">
                    {EVENT_ACTION[event.event_type] ?? event.event_type}
                    {meta && <span className="text-ink-subtle"> — {meta}</span>}
                    {isVerboseOnly(event.event_type, event.metadata) && (
                      <span className="ml-2 text-ink-faint text-xs">verbose</span>
                    )}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
