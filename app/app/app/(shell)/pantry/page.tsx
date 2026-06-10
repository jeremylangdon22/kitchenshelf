'use client'

import { useState, useMemo, useRef, useEffect } from 'react'
import { trpc } from '../../../lib/trpc'
import { type Item, KIND_ORDER, buildCatalogSubcategories } from '@gourmise/ui'
import { suggestCategory } from '../../../lib/suggest-category'

type KindFilter = 'all' | 'food' | 'supply' | 'household'

const KIND_OPTIONS: { value: KindFilter; label: string }[] = [
  { value: 'all',       label: 'All' },
  { value: 'food',      label: 'Food' },
  { value: 'supply',    label: 'Supplies' },
  { value: 'household', label: 'Household items' },
]

function BatteryIcon({ level, className }: { level: number; className?: string }) {
  const fillWidth = Math.round(13 * level)
  return (
    <svg viewBox="0 0 22 11" width="22" height="11" className={className} aria-hidden>
      <rect x="0.5" y="0.5" width="18" height="10" rx="2" stroke="currentColor" strokeWidth="1" fill="none" />
      <rect x="19" y="3.5" width="2.5" height="4" rx="0.75" fill="currentColor" />
      {fillWidth > 0 && <rect x="2" y="2" width={fillWidth} height="7" rx="1" fill="currentColor" />}
    </svg>
  )
}

function PantryQuickCreate({ allItems, kindFilter, initialName, onCreated, onClose }: {
  allItems: Item[]
  kindFilter: KindFilter
  initialName: string
  onCreated: (item: { id: number; name: string }) => void
  onClose: () => void
}) {
  function toTitleCase(s: string) { return s.trim().replace(/\b\w/g, c => c.toUpperCase()) }

  const allSubs = useMemo(() => {
    const filtered = kindFilter === 'all' ? allItems : allItems.filter(i => i.kind === kindFilter)
    return buildCatalogSubcategories(filtered)
  }, [allItems, kindFilter])

  const titledName = toTitleCase(initialName)
  const [name, setName] = useState(titledName)

  const bestCatalogId = useMemo(() => {
    const s = suggestCategory(titledName)
    if (s) {
      const match = allSubs.find(sub => sub.parent === s.parent && sub.name === s.sub)
      if (match) return match.id
    }
    return allSubs[0]?.id ?? null
  }, [allSubs]) // eslint-disable-line react-hooks/exhaustive-deps

  const [catalogId, setCatalogId] = useState<number | null>(bestCatalogId)

  useEffect(() => { setCatalogId(bestCatalogId) }, [bestCatalogId])
  const duplicate = allItems.find(i => i.name.toLowerCase() === name.trim().toLowerCase())
  const create = trpc.chef.createItem.useMutation({ onSuccess: onCreated })

  function submit() {
    if (!name.trim() || catalogId == null || !!duplicate || create.isPending) return
    create.mutate({ name: toTitleCase(name), catalogId: Number(catalogId) })
  }

  return (
    <div className="mt-2 border border-line rounded-lg overflow-hidden text-sm">
      <div className="px-3 py-3 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <input
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submit() } }}
            placeholder="Item name…"
            className="rounded border border-line px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring flex-1"
            data-1p-ignore autoComplete="off"
          />
          <button type="button" onClick={submit}
            disabled={create.isPending || !name.trim() || !!duplicate || catalogId == null}
            className="text-xs font-medium text-ink hover:underline disabled:opacity-50 shrink-0">
            Add
          </button>
          <button type="button" onClick={onClose}
            className="text-xs text-ink-muted hover:text-ink-secondary shrink-0">
            Cancel
          </button>
        </div>
        {duplicate ? (
          <p className="text-xs text-accent-ink">&quot;{duplicate.name}&quot; already exists — select it from search instead.</p>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-xs text-ink-muted shrink-0">Category:</span>
            <select
              value={catalogId ?? ''}
              onChange={e => setCatalogId(Number(e.target.value))}
              className="text-xs border border-line rounded px-1.5 py-0.5 bg-surface focus:outline-none focus:ring-1 focus:ring-ring flex-1 min-w-0"
            >
              {allSubs.map(sub => (
                <option key={sub.id} value={sub.id}>{sub.parent} › {sub.name}</option>
              ))}
            </select>
          </div>
        )}
        {create.error && <p className="text-xs text-danger-ink">{create.error.message}</p>}
      </div>
    </div>
  )
}

export default function PantryPage() {
  const [kindFilter, setKindFilter]         = useState<KindFilter>('all')
  const [localUnstarred, setLocalUnstarred] = useState<Set<number>>(new Set())
  const [localLow, setLocalLow]             = useState<Map<number, 'stocked' | 'low' | 'out'>>(new Map())
  const [actionMessage, setActionMessage]   = useState<{ text: string; color: 'amber' | 'red' } | null>(null)
  const [addOpen, setAddOpen]               = useState(false)
  const [addSearch, setAddSearch]           = useState('')
  const [showCreateTree, setShowCreateTree] = useState(false)
  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const { data: items, isLoading, error } =
    trpc.chef.listItems.useQuery(undefined, { retry: false })
  const { data: settings } = trpc.chef.getSettings.useQuery()
  const rightHanded = (settings?.dominant_hand ?? 'right') === 'right'
  const utils = trpc.useUtils()
  const invalidate = () => utils.chef.listItems.invalidate()

  const staple   = trpc.chef.setItemStaple.useMutation({ onSuccess: invalidate })
  const lowMut   = trpc.chef.setItemLow.useMutation({ onSuccess: invalidate })

  function showMessage(text: string, color: 'amber' | 'red') {
    setActionMessage({ text, color })
    if (messageTimer.current) clearTimeout(messageTimer.current)
    messageTimer.current = setTimeout(() => setActionMessage(null), 3000)
  }

  function toggleStaple(item: Item) {
    const removing = !localUnstarred.has(item.id)
    setLocalUnstarred(prev => {
      const next = new Set(prev)
      if (removing) next.add(item.id); else next.delete(item.id)
      return next
    })
    staple.mutate({ itemId: item.id, isStaple: !removing })
    showMessage(
      removing ? `${item.name} removed from your pantry` : `${item.name} added to your pantry`,
      'amber'
    )
  }

  function toggleLow(item: Item) {
    const current: 'stocked' | 'low' | 'out' = localLow.has(item.id)
      ? localLow.get(item.id)!
      : (item.low_level as 'low' | 'out') ?? 'stocked'
    const next: 'stocked' | 'low' | 'out' =
      current === 'stocked' ? 'low' : current === 'low' ? 'out' : 'stocked'
    setLocalLow(prev => new Map(prev).set(item.id, next))
    lowMut.mutate({ itemId: item.id, lowLevel: next })
    const msg = next === 'low' ? `${item.name} marked as running low`
              : next === 'out' ? `${item.name} marked as out`
              : `${item.name} marked as stocked`
    showMessage(msg, 'red')
  }

  function addItemToPantry(item: { id: number; name: string }) {
    staple.mutate({ itemId: item.id, isStaple: true })
    setLocalUnstarred(prev => { const next = new Set(prev); next.delete(item.id); return next })
    showMessage(`${item.name} added to your pantry`, 'amber')
    setAddSearch('')
    setShowCreateTree(false)
    setAddOpen(false)
  }

  const itemById = useMemo(
    () => new Map((items ?? []).map((i: Item) => [i.id, i])),
    [items]
  )

  function getPath(item: Item): string {
    const parts: string[] = []
    if (item.catalog_parent_name) parts.push(item.catalog_parent_name)
    if (item.catalog_name) parts.push(item.catalog_name)
    return parts.join(' › ')
  }

  const searchResults = useMemo(() => {
    if (!addSearch.trim()) return []
    const q = addSearch.toLowerCase()
    const seen = new Set<string>()
    return (items ?? [] as Item[]).filter(i => {
      if (i.is_staple && !localUnstarred.has(i.id)) return false
      if (kindFilter !== 'all' && i.kind !== kindFilter) return false
      if (!i.name.toLowerCase().includes(q)) return false
      if (seen.has(i.name.toLowerCase())) return false
      seen.add(i.name.toLowerCase())
      return true
    })
  }, [items, addSearch, localUnstarred, kindFilter])

  const staples = useMemo(() => {
    if (!items) return []
    return (items as Item[])
      .filter(i => (i.is_staple || localUnstarred.has(i.id)) && (kindFilter === 'all' || i.kind === kindFilter) && (!addSearch.trim() || i.name.toLowerCase().includes(addSearch.toLowerCase())))
      .sort((a, b) => {
        const kindDiff = (KIND_ORDER[a.kind] ?? 3) - (KIND_ORDER[b.kind] ?? 3)
        if (kindDiff !== 0) return kindDiff
        const pathA = getPath(a)
        const pathB = getPath(b)
        const fullA = pathA ? `${pathA} › ${a.name}` : a.name
        const fullB = pathB ? `${pathB} › ${b.name}` : b.name
        return fullA.localeCompare(fullB)
      })
  }, [items, kindFilter, localUnstarred, itemById, addSearch])

  const kindCls = (active: boolean) =>
    `rounded px-3 py-1 text-xs font-medium transition-colors ${active ? 'bg-surface-inverse text-white' : 'text-ink-muted hover:text-ink'}`

  const msgCls = actionMessage?.color === 'red' ? 'text-danger-ink' : 'text-accent'

  return (
    <div className="p-4 sm:p-8 max-w-3xl">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-6 relative">
        <h1 className="text-xl font-semibold text-ink">My Pantry</h1>
        <div className="order-last sm:order-none w-full sm:w-auto flex items-center gap-1 rounded-lg border border-line p-0.5">
          {KIND_OPTIONS.map(opt => (
            <button key={opt.value}
              onClick={() => setKindFilter(opt.value)}
              className={kindCls(kindFilter === opt.value)}>
              {opt.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => { setAddOpen(v => !v); setAddSearch(''); setShowCreateTree(false) }}
          className="ml-auto text-xs text-ink-subtle hover:text-ink transition-colors"
        >
          {addOpen ? 'Cancel' : '+ Add item'}
        </button>
        {actionMessage && (
          <span className={`absolute -bottom-5 left-0 right-0 text-sm pointer-events-none ${msgCls}`}>
            {actionMessage.text}
          </span>
        )}
      </div>

      {addOpen && (
        <div className="mb-4">
          <input
            autoFocus
            value={addSearch}
            onChange={e => { setAddSearch(e.target.value); setShowCreateTree(false) }}
            placeholder="Add items…"
            className="rounded-lg border border-line px-3 py-1.5 text-base sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-ring w-full mb-2"
            data-1p-ignore autoComplete="off"
          />
          {addSearch.trim() && !showCreateTree && (
            <div className="flex flex-wrap gap-1.5">
              {searchResults.slice(0, 12).map(item => {
                const path = getPath(item)
                return (
                  <button key={item.id} type="button"
                    onClick={() => addItemToPantry(item)}
                    className="text-xs rounded-full border border-line bg-white px-3 py-1 text-ink-secondary hover:border-line-inverse hover:text-ink transition-colors max-w-full overflow-hidden">
                    <span className="truncate block">{item.name}{path && <span className="text-ink-subtle ml-1.5">— {path}</span>}</span>
                  </button>
                )
              })}
              <button type="button" onClick={() => setShowCreateTree(true)}
                className="text-xs rounded-full border border-dashed border-line-strong px-3 py-1 text-ink-subtle hover:border-zinc-500 hover:text-ink-secondary transition-colors">
                + New
              </button>
            </div>
          )}
          {showCreateTree && items && (
            <PantryQuickCreate
              allItems={items as Item[]}
              kindFilter={kindFilter}
              initialName={addSearch}
              onCreated={addItemToPantry}
              onClose={() => setShowCreateTree(false)}
            />
          )}
        </div>
      )}

      {error          && <p className="mb-4 text-sm text-danger-ink">{error.message}</p>}
      {lowMut.error   && <p className="mb-2 text-sm text-danger-ink">{lowMut.error.message}</p>}
      {staple.error   && <p className="mb-2 text-sm text-danger-ink">{staple.error.message}</p>}

      {isLoading ? (
        <p className="text-ink-subtle text-sm">Loading…</p>
      ) : staples.length === 0 ? (
        <p className="text-ink-subtle text-sm">
          No pantry staples{kindFilter !== 'all' ? ' in this category' : ''}. Use + Add item or star items in My Domain.
        </p>
      ) : (
        <div>
          {staples.map(item => {
            const path = getPath(item)
            const lowState: 'stocked' | 'low' | 'out' = localLow.has(item.id)
              ? localLow.get(item.id)!
              : (item.low_level as 'low' | 'out') ?? 'stocked'
            const isUnstarred = localUnstarred.has(item.id)
            const batteryLevel = lowState === 'stocked' ? 1 : lowState === 'low' ? 0.5 : 0.15
            const batteryCls = lowState === 'out' ? 'text-danger-ink hover:text-ink-faint'
                             : lowState === 'low' ? 'text-amber-400 hover:text-ink-faint'
                             : 'text-ink-faint hover:text-amber-400'
            const lowTitle = lowState === 'stocked' ? 'Mark as running low'
                           : lowState === 'low'     ? 'Mark as out'
                           : 'Mark as stocked'
            return (
              <div key={item.id} className="flex items-center gap-3 py-1.5 border-b border-line-subtle text-sm">
                <button
                  onClick={() => toggleLow(item)}
                  disabled={lowMut.isPending}
                  title={lowTitle}
                  className={`disabled:opacity-50 transition-colors shrink-0 ${rightHanded ? 'order-last' : 'order-first'} ${batteryCls}`}
                >
                  <BatteryIcon level={batteryLevel} />
                </button>
                <div className="flex-1 min-w-0">
                  <div className="text-ink">{item.name}</div>
                  {path && <div className="text-xs text-ink-subtle truncate">{path}</div>}
                </div>
                <button
                  onClick={() => toggleStaple(item)}
                  disabled={staple.isPending}
                  title={isUnstarred ? 'Re-add to pantry' : 'Remove from pantry'}
                  className={`text-sm w-4 text-center disabled:opacity-50 transition-colors shrink-0 ${rightHanded ? 'order-first' : 'order-last'} ${isUnstarred ? 'text-ink-faint hover:text-accent' : 'text-accent hover:text-ink-faint'}`}
                >★</button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
