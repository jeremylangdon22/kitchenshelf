'use client'

import { useState, useMemo, useRef, useEffect } from 'react'
import Link from 'next/link'
import { toRecipeSlug } from '../../../lib/recipe-slug'
import { usePathname } from 'next/navigation'
import { trpc } from '../../../lib/trpc'
import { type Item, KIND_ORDER } from '@gourmise/ui'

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

type RecipeRef = {
  recipeExternalUid: string
  recipeTitle: string
  quantityDisplay: string | null
  variantText: string | null
}

type ListEntry = {
  key: string
  itemId: number
  name: string
  kind: string
  category: string
  sortKey: string
  onShop: boolean
  isChecked: boolean
  isStaple: boolean
  lowLevel: string | null
  recipes: RecipeRef[]
}

type DisplayRow =
  | { type: 'header'; category: string }
  | { type: 'item'; entry: ListEntry }

export default function ShopPage() {
  const [checkedStaples, setCheckedStaples] = useState<Set<number>>(new Set())
  const [localStapled, setLocalStapled]     = useState<Set<number>>(new Set())
  const [expandedQtys, setExpandedQtys]     = useState<Set<string>>(new Set())
  const [toast, setToast]                   = useState<string | null>(null)
  const toastTimer                          = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pathname                            = usePathname()

  const { data: shopData, isLoading: shopLoading, error: shopError } =
    trpc.grocery.list.useQuery(undefined, { retry: false })
  const { data: allItems, isLoading: itemsLoading } =
    trpc.chef.listItems.useQuery(undefined, { retry: false })
  const { data: settings } = trpc.chef.getSettings.useQuery()
  const rightHanded = (settings?.dominant_hand ?? 'right') === 'right'

  const utils = trpc.useUtils()
  const invalidateList  = () => utils.grocery.list.invalidate()
  const invalidateItems = () => utils.chef.listItems.invalidate()

  useEffect(() => {
    utils.chef.listItems.invalidate()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  const toggleItem = trpc.grocery.toggleItem.useMutation({ onSuccess: invalidateList })
  const setStaple  = trpc.chef.setItemStaple.useMutation({ onSuccess: () => { invalidateItems(); invalidateList() } })

  const itemById = useMemo(
    () => new Map((allItems ?? []).map((i: Item) => [i.id, i])),
    [allItems]
  )

  function getPath(item: Item): string {
    const parts: string[] = []
    if (item.catalog_parent_name) parts.push(item.catalog_parent_name)
    if (item.catalog_name) parts.push(item.catalog_name)
    return parts.join(' › ')
  }

  function makeSortKey(kind: string, path: string, name: string): string {
    const kindPrefix = String(KIND_ORDER[kind] ?? 3)
    const full = path ? `${path} › ${name}` : name
    return `${kindPrefix}-${full}`
  }

  const shopItemByItemId = useMemo(
    () => new Map((shopData?.items ?? []).map(si => [si.item_id, si])),
    [shopData]
  )

  const unifiedList = useMemo((): ListEntry[] => {
    if (!allItems || !shopData) return []
    const entries: ListEntry[] = []
    const shownItemIds = new Set<number>()

    function categoryFor(path: string, kind: string): string {
      return path.split(' › ')[0] || kind
    }

    // Pantry staples (low/out) — shown with battery indicator
    for (const item of allItems as Item[]) {
      if (!item.is_staple || item.low_level === null) continue
      const path = getPath(item)
      const shopItem = shopItemByItemId.get(item.id)
      entries.push({
        key: `item-${item.id}`,
        itemId: item.id,
        name: item.name,
        kind: item.kind,
        category: categoryFor(path, item.kind),
        sortKey: makeSortKey(item.kind, path, item.name),
        onShop: !!shopItem,
        isChecked: shopItem?.is_checked ?? checkedStaples.has(item.id),
        isStaple: true,
        lowLevel: item.low_level ?? null,
        recipes: shopItem?.recipes.map(r => ({
          recipeExternalUid: r.recipe_external_uid,
          recipeTitle: r.recipe_title,
          quantityDisplay: r.quantity_display,
          variantText: r.variant_text,
        })) ?? [],
      })
      shownItemIds.add(item.id)
    }

    // Shop items — skip those already shown above (low/out staples)
    for (const si of shopData.items) {
      if (shownItemIds.has(si.item_id)) continue
      const item = itemById.get(si.item_id)
      const path = item ? getPath(item) : ''
      const isStaple = si.is_staple || localStapled.has(si.item_id)
      entries.push({
        key: `si-${si.item_id}`,
        itemId: si.item_id,
        name: si.name,
        kind: item?.kind ?? 'food',
        category: categoryFor(path, item?.kind ?? 'food'),
        sortKey: makeSortKey(item?.kind ?? 'food', path, si.name),
        onShop: true,
        isChecked: si.is_checked,
        isStaple,
        lowLevel: si.low_level,
        recipes: si.recipes.map(r => ({
          recipeExternalUid: r.recipe_external_uid,
          recipeTitle: r.recipe_title,
          quantityDisplay: r.quantity_display,
          variantText: r.variant_text,
        })),
      })
    }

    return entries.sort((a, b) => a.sortKey.localeCompare(b.sortKey))
  }, [allItems, shopData, itemById, localStapled, shopItemByItemId, checkedStaples])

  const displayRows = useMemo((): DisplayRow[] => {
    const rows: DisplayRow[] = []
    let lastCategory = ''
    for (const entry of unifiedList) {
      if (entry.category !== lastCategory) {
        rows.push({ type: 'header', category: entry.category })
        lastCategory = entry.category
      }
      rows.push({ type: 'item', entry })
    }
    return rows
  }, [unifiedList])

  function flash(msg: string) {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast(msg)
    toastTimer.current = setTimeout(() => setToast(null), 2500)
  }

  function togglePantry(entry: ListEntry) {
    if (entry.itemId < 0) return
    if (entry.isStaple) {
      setLocalStapled(prev => { const next = new Set(prev); next.delete(entry.itemId); return next })
      setStaple.mutate({ itemId: entry.itemId, isStaple: false })
      flash(`${entry.name} removed from pantry`)
    } else {
      setLocalStapled(prev => new Set(prev).add(entry.itemId))
      setStaple.mutate({ itemId: entry.itemId, isStaple: true })
      flash(`${entry.name} added to pantry`)
    }
  }

  function handleCheck(entry: ListEntry) {
    if (entry.onShop) {
      toggleItem.mutate({ itemId: entry.itemId })
    } else {
      setCheckedStaples(prev => {
        const next = new Set(prev)
        if (next.has(entry.itemId)) next.delete(entry.itemId); else next.add(entry.itemId)
        return next
      })
    }
  }

  const isLoading = shopLoading || itemsLoading

  return (
    <div className="p-4 sm:p-8 max-w-3xl">
      <div className="flex items-center gap-3 mb-6">
        <h1 className={`text-xl font-semibold ${toast ? 'text-accent' : 'text-ink'}`}>
          {toast ?? 'Shopping List'}
        </h1>
      </div>

      {shopError && <p className="mb-4 text-sm text-danger-ink">{shopError.message}</p>}

      {isLoading ? (
        <p className="text-ink-subtle text-sm">Loading…</p>
      ) : unifiedList.length === 0 ? (
        <p className="text-ink-subtle text-sm">Nothing on your list yet. Add recipes from your collection to get started.</p>
      ) : (
        <div>
          {displayRows.map((row, rowIdx) => {
            if (row.type === 'header') {
              return (
                <div key={`header-${row.category}`} className="text-xs text-ink-subtle pt-5 pb-1 first:pt-0">
                  {row.category}
                </div>
              )
            }
            const entry = row.entry
            const nextRow = displayRows[rowIdx + 1]
            const nextIsChecked = nextRow?.type === 'item' && nextRow.entry.isChecked
            const borderCls = entry.isChecked && nextIsChecked ? 'border-b border-transparent' : 'border-b border-line-subtle'
            return (
              <div key={entry.key} className={`flex items-center gap-3 ${entry.isChecked ? 'py-0.5' : 'py-2'} ${borderCls} ${rightHanded ? '' : 'flex-row-reverse'}`}>
                {/* indicator: battery or star */}
                <div className="w-[22px] shrink-0 flex items-center justify-center">
                  {entry.isStaple && localStapled.has(entry.itemId) ? (
                    <button
                      onClick={() => togglePantry(entry)}
                      disabled={setStaple.isPending}
                      title="Remove from pantry"
                      className="disabled:opacity-50 transition-colors text-ink-faint hover:text-ink-muted"
                    >
                      <BatteryIcon level={1} />
                    </button>
                  ) : entry.isStaple ? (
                    <BatteryIcon
                      level={entry.lowLevel === 'out' ? 0.15 : entry.lowLevel === 'low' ? 0.5 : 1}
                      className={entry.lowLevel === 'out' ? 'text-danger-ink' : entry.lowLevel === 'low' ? 'text-amber-400' : 'text-ink-subtle'}
                    />
                  ) : entry.recipes.length > 0 && entry.itemId > 0 ? (
                    <button
                      onClick={() => togglePantry(entry)}
                      disabled={setStaple.isPending}
                      title="Add to pantry"
                      className="w-full flex items-center justify-center disabled:opacity-50 transition-colors text-sm leading-none text-ink-subtle hover:text-amber-400"
                    >☆</button>
                  ) : null}
                </div>

                {/* item name */}
                <div className="flex-1 min-w-0">
                  <span className={`text-sm ${entry.isChecked ? 'line-through text-ink-faint' : 'text-ink'}`}>
                    {entry.name}
                  </span>
                </div>

                {/* stacked recipe + quantity */}
                {entry.recipes.length > 0 && !entry.isChecked && (
                  <div className={`min-w-0 ${entry.recipes.some((r, i) => expandedQtys.has(`${entry.key}-${r.recipeExternalUid}-${i}`)) ? 'max-w-[70%]' : 'max-w-[44%]'} flex flex-col items-end gap-0.5`}>
                    {entry.recipes.map((r, i) => {
                      const qtyKey = `${entry.key}-${r.recipeExternalUid}-${i}`
                      const expanded = expandedQtys.has(qtyKey)
                      return (
                        <div key={`${r.recipeExternalUid}-${i}`} className="flex items-baseline gap-1 min-w-0 max-w-full">
                          {r.quantityDisplay && (
                            <>
                              <button
                                type="button"
                                title={r.variantText ?? r.quantityDisplay}
                                onClick={e => { e.stopPropagation(); setExpandedQtys(prev => { const next = new Set(prev); if (expanded) next.delete(qtyKey); else next.add(qtyKey); return next }) }}
                                className={`text-xs tabular-nums ${expanded ? 'flex-1 min-w-0 whitespace-normal break-words text-right' : 'text-left truncate max-w-[140px]'} ${entry.isChecked ? 'text-ink-faint' : 'text-ink-subtle active:text-ink-secondary'}`}
                              >
                                {expanded && r.variantText ? `${r.quantityDisplay} ${r.variantText}` : `${r.quantityDisplay}${r.variantText ? '…' : ''}`}
                              </button>
                              <span className="text-xs shrink-0 text-ink-faint">·</span>
                            </>
                          )}
                          <Link
                            href={`/recipes/${toRecipeSlug(r.recipeTitle, r.recipeExternalUid)}?from=shop`}
                            className={`text-xs shrink-0 max-w-[120px] truncate transition-colors ${entry.isChecked ? 'text-ink-faint' : 'text-ink-subtle hover:text-ink-secondary'}`}
                          >
                            {r.recipeTitle}
                          </Link>
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* checkbox */}
                <button
                  onClick={() => handleCheck(entry)}
                  disabled={toggleItem.isPending}
                  className="shrink-0 w-6 h-6 rounded border border-line-strong flex items-center justify-center text-ink-muted hover:border-zinc-500 disabled:opacity-50 transition-colors"
                  aria-label={entry.isChecked ? 'Uncheck' : 'Check'}
                >
                  {entry.isChecked && (
                    <svg width="11" height="9" viewBox="0 0 11 9" fill="none" aria-hidden>
                      <path d="M1 4l3 3.5L10 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  )}
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
