'use client'

import { useState, useMemo, useEffect, useRef, type ReactNode } from 'react'
import { trpc } from '../../../../../lib/trpc'
import { suggestCategory } from '../../../../../lib/suggest-category'
import { buildCatalogSubcategories } from '@gourmise/ui'

// NFD decomposes é → e + combining acute; stripping ̀-ͯ leaves base letters.
const deAccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

type QtyOption = { display: string; value: number | null }

const UNIT_ROW_DEFS: Array<{ name: string; label: string; quantities: QtyOption[] }> = [
  { name: 'tsp',  label: 'tsp',     quantities: [
    {display:'¼',value:.25},{display:'½',value:.5},{display:'¾',value:.75},
    {display:'1',value:1},{display:'1½',value:1.5},{display:'2',value:2},
    {display:'2½',value:2.5},{display:'3',value:3},
  ]},
  { name: 'tbsp', label: 'tbsp',  quantities: [
    {display:'½',value:.5},{display:'1',value:1},{display:'1½',value:1.5},
    {display:'2',value:2},{display:'3',value:3},{display:'4',value:4},
  ]},
  { name: 'cup',  label: 'cup',     quantities: [
    {display:'¼',value:.25},{display:'⅓',value:1/3},{display:'½',value:.5},
    {display:'⅔',value:2/3},{display:'¾',value:.75},{display:'1',value:1},
    {display:'1½',value:1.5},{display:'2',value:2},{display:'3',value:3},{display:'4',value:4},
  ]},
  { name: 'oz',   label: 'oz',      quantities: [
    {display:'1',value:1},{display:'2',value:2},{display:'3',value:3},{display:'4',value:4},
    {display:'6',value:6},{display:'8',value:8},{display:'12',value:12},{display:'16',value:16},
  ]},
  { name: 'lb',   label: 'lb',      quantities: [
    {display:'¼',value:.25},{display:'½',value:.5},{display:'1',value:1},
    {display:'1½',value:1.5},{display:'2',value:2},{display:'3',value:3},
  ]},
]

export function parseFraction(s: string): number | null {
  if (!s.trim()) return null
  const mixed = s.trim().match(/^(\d+)\s+(\d+)\/(\d+)$/)
  if (mixed) return parseInt(mixed[1]) + parseInt(mixed[2]) / parseInt(mixed[3])
  const frac = s.trim().match(/^(\d+)\/(\d+)$/)
  if (frac) return parseInt(frac[1]) / parseInt(frac[2])
  const n = parseFloat(s)
  return isNaN(n) ? null : n
}

export function displayQuantity(qty: number | null, unitName: string | null, pluralName?: string | null): string {
  if (qty === null) return unitName ?? ''
  const FRACS: [number, string][] = [
    [1/4,'¼'],[1/3,'⅓'],[1/2,'½'],[2/3,'⅔'],[3/4,'¾'],
  ]
  const whole = Math.floor(qty)
  const frac  = qty - whole
  const fracStr = FRACS.find(([v]) => Math.abs(frac - v) < 0.005)?.[1]
  let qStr: string
  if (whole === 0)            qStr = fracStr ?? String(qty)
  else if (Math.abs(frac) < 0.005) qStr = String(whole)
  else                        qStr = fracStr ? `${whole}${fracStr}` : String(qty)
  const displayUnit = qty > 1 && pluralName ? pluralName : unitName
  return displayUnit ? `${qStr} ${displayUnit}` : qStr
}

function boldIngredientName(variantText: string | null, itemName: string | null): ReactNode {
  if (!variantText) return itemName ? <strong className="font-semibold">{itemName}</strong> : null
  if (!itemName) return variantText
  const words = itemName.trim().split(/\s+/)
  const pattern = words
    .map((w, i) => {
      const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return i === words.length - 1 ? `${esc}(?:e?s)?` : esc
    })
    .join('[\\s-]+')
  const parts = variantText.split(new RegExp(`(${pattern})`, 'i'))
  if (parts.length === 1) return variantText
  return <>{parts.map((p, i) => i % 2 === 1 ? <strong key={i} className="font-semibold">{p}</strong> : p)}</>
}

function DraftPreview({ draft, qtyDisplay, contained, onAmountClick, onFoodClick }: {
  draft: IngredientDraft
  qtyDisplay: string | null
  contained?: boolean
  onAmountClick?: () => void
  onFoodClick?: () => void
}) {
  const hasContent = !!(draft.count || qtyDisplay || draft.modifier || draft.itemName)
  const label = boldIngredientName(draft.variantText || null, draft.itemName)
  const amountText = [draft.count, qtyDisplay, draft.modifier].filter(Boolean).join(' ')

  if (contained) {
    return (
      <div className="flex gap-2 items-baseline text-sm pb-2 mb-1 border-b border-line-subtle">
        {amountText && onAmountClick ? (
          <button type="button" onClick={onAmountClick} className="text-ink-muted hover:text-ink transition-colors">
            {amountText}
          </button>
        ) : (
          <>
            {draft.count && <span className="text-ink-muted">{draft.count}</span>}
            {qtyDisplay && <span className="text-ink-muted">{qtyDisplay}</span>}
            {draft.modifier && <span className="text-ink-muted">{draft.modifier}</span>}
          </>
        )}
        {label && onFoodClick ? (
          <button type="button" onClick={onFoodClick} className="text-ink hover:opacity-70 transition-opacity text-left">
            {label}
          </button>
        ) : label ? (
          <span className="text-ink">{label}</span>
        ) : null}
        {draft.note && <span className="text-ink-subtle text-xs">{draft.note}</span>}
        {!hasContent && <span className="text-ink-faint text-xs italic">set fields below…</span>}
      </div>
    )
  }

  if (!hasContent) return null
  const summary = [draft.count, qtyDisplay, draft.modifier].filter(Boolean).join(' ')
  return (
    <div className="col-span-full grid grid-cols-subgrid text-sm text-ink-subtle pb-0.5 pt-0.5">
      <span className="col-span-4 flex items-center gap-1.5">
        <span className="text-xs font-medium text-ink-faint">▼ Preview</span>
        {summary && <span className="text-xs">{summary}</span>}
      </span>
      <span className="col-span-2">
        {label}
      </span>
    </div>
  )
}

export type ItemFlat = {
  id: number
  catalog_id: number | null
  catalog_name: string | null
  catalog_parent_name: string | null
  name: string
  chef_id: number | null
}

export type PartFlat = {
  name: string
  ingredientSingularName: string | null
  itemId: number
  itemName: string
}

export type IngredientDraft = {
  name: string
  itemId: number | null
  itemName: string | null
  count: string
  quantity: string
  unitId: number | null
  unitName: string | null
  unitPluralName: string | null
  modifier: string
  variantText: string
  note: string
}

export const emptyDraft = (): IngredientDraft => ({
  name: '', itemId: null, itemName: null,
  count: '', quantity: '', unitId: null, unitName: null, unitPluralName: null, modifier: '', variantText: '', note: '',
})

const COUNT_OPTIONS = [1, 2, 3, 4, 5, 6]

function QuickCreateItem({ allItems, allParts = [], initialName, onCreated, onCancel }: {
  allItems: ItemFlat[]
  allParts?: PartFlat[]
  initialName: string
  onCreated: (item: { id: number; name: string }) => void
  onCancel: () => void
}) {
  function toTitleCase(s: string) { return s.trim().replace(/\b\w/g, c => c.toUpperCase()) }

  const [name, setName] = useState(toTitleCase(initialName))
  const allSubs = useMemo(() => buildCatalogSubcategories(allItems), [allItems])
  const create = trpc.recipe.createChefItem.useMutation({ onSuccess: onCreated })

  const initialCatalogId = useMemo(() => {
    const s = suggestCategory(toTitleCase(initialName))
    if (s) {
      const match = allSubs.find(sub => sub.parent === s.parent && sub.name === s.sub)
      if (match) return match.id
    }
    return allSubs[0]?.id ?? null
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const [catalogId, setCatalogId] = useState<number | null>(initialCatalogId)
  const duplicate = allItems.find(i => i.name.toLowerCase() === name.trim().toLowerCase())
  const duplicatePart = !duplicate ? allParts.find(p => p.name.toLowerCase() === name.trim().toLowerCase()) : undefined

  function submit() {
    if (!name.trim() || catalogId == null || !!duplicate || !!duplicatePart || create.isPending) return
    create.mutate({ name: toTitleCase(name), catalogId: Number(catalogId) })
  }

  return (
    <div className="mt-2 border border-line rounded-lg overflow-hidden">
      <div className="px-3 py-3 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <input
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submit() } }}
            placeholder="Food item name…"
            className="rounded border border-line px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring flex-1"
            data-1p-ignore autoComplete="off"
          />
          <button type="button" onClick={submit}
            disabled={create.isPending || !name.trim() || !!duplicate || !!duplicatePart || catalogId == null}
            className="text-xs font-medium text-ink hover:underline disabled:opacity-50 shrink-0">
            Add
          </button>
          <button type="button" onClick={onCancel}
            className="text-xs text-ink-muted hover:text-ink-secondary shrink-0">
            Cancel
          </button>
        </div>
        {duplicate ? (
          <p className="text-xs text-accent-ink">&quot;{duplicate.name}&quot; already exists — select it from search instead.</p>
        ) : duplicatePart ? (
          <p className="text-xs text-accent-ink">&quot;{duplicatePart.name}&quot; is a part of {duplicatePart.itemName} — select &quot;{duplicatePart.name}&quot; from search instead.</p>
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

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function QuantityPicker({ units, unitId, quantity, onChange }: {
  units: Array<{ id: number; name: string; plural_name: string }>
  unitId: number | null
  quantity: string
  onChange: (unitId: number | null, unitName: string | null, quantity: string) => void
}) {
  const unitByName = useMemo(() => new Map(units.map(u => [u.name, u.id])), [units])
  const unitIdToName = useMemo(() => new Map(units.map(u => [u.id, u.name])), [units])

  // Track selection by row name (works even before DB units load)
  const [selRowName, setSelRowName] = useState<string | null>(null)
  const [selQty, setSelQty] = useState<string>('')

  // Sync from props when editing an existing ingredient (once units load)
  useEffect(() => {
    if (unitId !== null && units.length > 0) {
      const name = unitIdToName.get(unitId) ?? null
      if (name) { setSelRowName(name); setSelQty(quantity) }
    }
    // Don't reset on null — clear() handles that directly
  }, [unitId, quantity, unitIdToName, units.length])

  const selectedRow = selRowName ? UNIT_ROW_DEFS.find(r => r.name === selRowName) ?? null : null
  const selectedOpt = selectedRow
    ? selectedRow.quantities.find(opt =>
        opt.value === null ? selQty === '' : Math.abs(parseFloat(selQty) - opt.value) < 0.001
      ) ?? null
    : null

  function select(row: typeof UNIT_ROW_DEFS[0], opt: QtyOption) {
    const qty = opt.value === null ? '' : String(opt.value)
    setSelRowName(row.name)
    setSelQty(qty)
    onChange(unitByName.get(row.name) ?? null, row.name, qty)
  }

  function clear() {
    setSelRowName(null)
    setSelQty('')
    onChange(null, null, '')
  }

  if (selectedRow && selectedOpt) {
    const displayLabel = selectedOpt.value === null
      ? selectedRow.label
      : `${selectedOpt.display} ${selectedRow.label}`
    return (
      <button
        type="button"
        onClick={clear}
        className="text-xs rounded-full bg-surface-inverse text-white font-medium px-3 py-1 hover:bg-zinc-700 transition-colors"
      >
        {displayLabel}
      </button>
    )
  }

  return (
    <div className="w-full space-y-1">
      {UNIT_ROW_DEFS.map(row => (
        <div key={row.name} className="flex items-center gap-1.5">
          <span className="text-xs font-medium w-14 shrink-0 text-ink-muted">
            {row.label}
          </span>
          <div className="flex flex-wrap gap-1">
            {row.quantities.map(opt => (
              <button
                key={opt.display}
                type="button"
                onClick={() => select(row, opt)}
                className="text-xs font-medium rounded-full px-2.5 py-0.5 border border-line text-ink-secondary hover:border-zinc-500 hover:text-ink transition-colors"
              >
                {opt.display}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

const MODIFIER_GROUPS: Array<{ label: string; options: string[] }> = [
  { label: 'Size',        options: ['small', 'medium', 'large', 'extra-large', 'jumbo'] },
  { label: 'Container',   options: ['can', 'jar', 'bottle', 'bag', 'box', 'carton', 'packet', 'tin'] },
  { label: 'Approximate', options: ['pinch', 'dash', 'handful', 'bunch', 'sprig', 'stalk'] },
  { label: 'Piece',       options: ['slice', 'wedge', 'strip', 'piece', 'clove', 'head', 'knob', 'ear'] },
]

const inputCls = 'rounded border border-line px-2 py-1 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-ring'
const pillCls = 'text-xs rounded-full bg-surface-inverse text-white font-medium px-3 py-0.5 hover:bg-zinc-700 transition-colors'
const placeholderCls = 'text-xs text-ink-subtle hover:text-ink-secondary transition-colors'
const tabCls = 'border-l border-t border-r border-line-strong rounded-t-sm px-1.5 -mx-1.5'
const inactiveTabCls = 'border-b border-line-strong'

export function IngredientForm({
  units, allItems, allParts = [], onSave, onCancel, onDelete, isPending, error, initial, mode = 'grid',
}: {
  units: Array<{ id: number; name: string; plural_name: string }>
  allItems: ItemFlat[]
  allParts?: PartFlat[]
  onSave: (draft: IngredientDraft) => void
  onCancel: () => void
  onDelete?: () => void
  isPending: boolean
  error?: string | null
  initial?: IngredientDraft
  mode?: 'grid' | 'panel'
}) {
  const [draft, setDraft] = useState<IngredientDraft>(initial ?? emptyDraft())
  const [activeField, setActiveField] = useState<'amount' | 'food' | null>(initial ? null : 'amount')
  const [showTree, setShowTree] = useState(false)
  const [_showAllResults, setShowAllResults] = useState(false)
  const [foodSearchQuery, setFoodSearchQuery] = useState('')
  const [typedQtyUnit, setTypedQtyUnit] = useState<string | null>(() => {
    if (!initial?.unitName || !initial?.quantity) return null
    const row = UNIT_ROW_DEFS.find(r => r.name === initial.unitName)
    if (!row) return null
    return row.quantities.some(q => q.value !== null && String(q.value) === initial.quantity) ? null : initial.unitName
  })
  const [typedModifier, setTypedModifier] = useState(
    !!initial?.modifier && !MODIFIER_GROUPS.some(g => g.options.includes(initial.modifier))
  )
  const [typedCount, setTypedCount] = useState(
    !!initial?.count && !COUNT_OPTIONS.includes(Number(initial.count))
  )
  const unitByName = useMemo(() => new Map(units.map(u => [u.name, u.id])), [units])
  const unitPluralByName = useMemo(() => new Map(units.map(u => [u.name, u.plural_name])), [units])
  const resolveIngredientLine = trpc.recipe.resolveIngredientLine.useMutation()
  const variantTextRef = useRef<HTMLInputElement>(null)

  function handlePreviewAmountClick() {
    setActiveField('amount')
  }

  function handlePreviewFoodClick() {
    setFoodSearchQuery(draft.itemName ?? '')
    setActiveField('food')
    if (draft.variantText.trim()) {
      setTimeout(() => variantTextRef.current?.focus(), 0)
    }
  }

  function handleVariantTextBlur() {
    const catchallItem = allItems.find(i => i.name === 'Other')
    const isUnresolved = draft.itemId === null || (catchallItem != null && Number(draft.itemId) === Number(catchallItem.id))
    if (!isUnresolved) return
    const text = draft.variantText.trim()
    if (!text) return
    const wasNull = draft.itemId === null
    resolveIngredientLine.mutate({ line: text }, {
      onSuccess: result => {
        if (result) {
          setDraft(d => ({ ...d, itemId: result.itemId, itemName: result.itemName, variantText: result.variantText ?? d.variantText }))
          setFoodSearchQuery(result.itemName)
        } else if (wasNull && catchallItem) {
          setDraft(d => ({ ...d, itemId: catchallItem.id, itemName: catchallItem.name }))
        }
      },
    })
  }

  function getPath(item: ItemFlat): string {
    const itemParts: string[] = []
    if (item.catalog_parent_name && item.catalog_parent_name !== item.name) itemParts.push(item.catalog_parent_name)
    if (item.catalog_name && item.catalog_name !== item.name) itemParts.push(item.catalog_name)
    return itemParts.join(' › ')
  }

  useEffect(() => { setShowAllResults(false) }, [foodSearchQuery])

  type PartResult = { kind: 'part'; part: PartFlat }
  type ItemResult = { kind: 'item'; item: ItemFlat }
  const searchResults = useMemo((): Array<PartResult | ItemResult> => {
    if (activeField !== 'food' || foodSearchQuery.trim().length < 2) return []
    const q = deAccent(foodSearchQuery.toLowerCase())
    const results: Array<PartResult | ItemResult> = []
    for (const part of allParts) {
      if (deAccent(part.name.toLowerCase()).includes(q) || deAccent(part.ingredientSingularName?.toLowerCase() ?? '').includes(q)) {
        results.push({ kind: 'part', part })
      }
    }
    const seen = new Set<string>()
    for (const item of allItems) {
      if (!deAccent(item.name.toLowerCase()).includes(q)) continue
      if (seen.has(item.name.toLowerCase())) continue
      seen.add(item.name.toLowerCase())
      results.push({ kind: 'item', item })
    }
    return results
  }, [allItems, allParts, foodSearchQuery, activeField])

  const isDirty = useMemo(() => {
    if (!initial) return true
    return (
      draft.count !== initial.count ||
      draft.quantity !== initial.quantity ||
      draft.unitId !== initial.unitId ||
      draft.unitName !== initial.unitName ||
      draft.modifier !== initial.modifier ||
      draft.variantText !== initial.variantText ||
      draft.note !== initial.note ||
      draft.itemId !== initial.itemId
    )
  }, [draft, initial])

  const qtyDisplay = draft.unitName
    ? displayQuantity(parseFraction(draft.quantity), draft.unitName, draft.unitPluralName)
    : null
  const amountParts = [draft.count || null, qtyDisplay || null, draft.modifier || null].filter(Boolean)
  const amountDisplay = amountParts.length > 0 ? amountParts.join(' · ') : null

  function toggle(field: 'amount' | 'food') {
    setActiveField(f => f === field ? null : field)
  }

  function handleSave() {
    const variantText = draft.variantText.trim().toLowerCase() === (draft.itemName ?? '').toLowerCase()
      ? ''
      : draft.variantText
    onSave({ ...draft, variantText })
  }

  // Shared food-item pill state
  // eslint-disable-next-line eqeqeq
  const isCanonicalPart = !!draft.variantText.trim() && !!allParts?.some(p => p.itemId == draft.itemId && p.name === draft.variantText)
  const pillName = draft.itemId !== null
    ? (isCanonicalPart ? draft.variantText : draft.itemName)
    : null

  function handleFoodPillClick() {
    if (activeField === 'food') {
      setFoodSearchQuery('')
      setActiveField(null)
    } else {
      setFoodSearchQuery(pillName ?? '')
      setActiveField('food')
      if (draft.variantText.trim()) {
        setTimeout(() => variantTextRef.current?.focus(), 0)
      }
    }
  }

  // Shared expansion panel content (used by both panel and grid modes)
  function renderExpansion() {
    return (
      <>
        {error && <p className="text-xs text-danger-ink mb-1">{error}</p>}
        {activeField === 'amount' && (
          <div className="grid grid-cols-[auto_3fr_2fr]">
            {/* Count column */}
            <div className="flex flex-col gap-1 pr-4 items-start">
              <span className="text-xs font-medium text-ink-muted mb-0.5">Count</span>
              {COUNT_OPTIONS.map(n => (
                <button key={n} type="button"
                  onClick={() => {
                    setTypedCount(false)
                    if (String(n) === draft.count) {
                      setDraft(d => ({ ...d, count: '' }))
                    } else {
                      setDraft(d => ({ ...d, count: String(n) }))
                    }
                  }}
                  className={`text-xs font-medium rounded-full px-2.5 py-0.5 border transition-colors ${
                    String(n) === draft.count
                      ? 'bg-surface-inverse text-white border-transparent hover:bg-zinc-700'
                      : 'border-line text-ink-secondary hover:border-zinc-500 hover:text-ink'
                  }`}>
                  {n}
                </button>
              ))}
              <input
                type="text"
                value={typedCount ? draft.count : ''}
                onChange={e => { setTypedCount(true); setDraft(d => ({ ...d, count: e.target.value })) }}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); setActiveField(null) } }}
                placeholder="or type…"
                className={`text-xs rounded-full border px-2.5 py-0.5 w-16 focus:outline-none transition-colors ${typedCount && draft.count ? 'bg-surface-inverse text-white border-transparent' : 'border-dashed border-line-strong text-ink-secondary'}`}
                data-1p-ignore autoComplete="off"
              />
            </div>
            {/* Quantity column */}
            <div className="space-y-1 border-l border-line px-4">
              <span className="text-xs font-medium text-ink-muted block mb-0.5">Quantity</span>
              {UNIT_ROW_DEFS.map(row => (
                <div key={row.name} className="flex items-start gap-2 py-1.5">
                  <span className="text-xs font-semibold text-ink-secondary shrink-0 w-9 pt-0.5">{row.label}</span>
                  <div className="flex flex-wrap gap-1">
                    {row.quantities.map(opt => {
                      const optQty = opt.value === null ? '' : String(opt.value)
                      const isSelected = row.name === draft.unitName && optQty === draft.quantity
                      return (
                        <button key={opt.display} type="button"
                          onClick={() => {
                            setTypedQtyUnit(null)
                            if (isSelected) {
                              setDraft(d => ({ ...d, unitId: null, unitName: null, unitPluralName: null, quantity: '' }))
                            } else {
                              setDraft(d => ({ ...d, unitId: unitByName.get(row.name) ?? null, unitName: row.name, unitPluralName: unitPluralByName.get(row.name) ?? null, quantity: optQty }))
                            }
                          }}
                          className={`text-xs font-medium rounded-full px-2.5 py-0.5 border transition-colors ${
                            isSelected
                              ? 'bg-surface-inverse text-white border-transparent hover:bg-zinc-700'
                              : 'border-line text-ink-secondary hover:border-zinc-500 hover:text-ink'
                          }`}>
                          {opt.display}
                        </button>
                      )
                    })}
                    {row.quantities.some(q => q.value !== null) && (
                      <input
                        type="text"
                        value={typedQtyUnit === row.name ? draft.quantity : ''}
                        onChange={e => { setTypedQtyUnit(row.name); setDraft(d => ({ ...d, unitId: unitByName.get(row.name) ?? null, unitName: row.name, unitPluralName: unitPluralByName.get(row.name) ?? null, quantity: e.target.value })) }}
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); setActiveField(null) } }}
                        placeholder="or type…"
                        className={`text-xs rounded-full border px-2.5 py-0.5 w-20 focus:outline-none transition-colors ${typedQtyUnit === row.name && draft.quantity ? 'bg-surface-inverse text-white border-transparent' : 'border-dashed border-line-strong text-ink-secondary'}`}
                        data-1p-ignore autoComplete="off"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
            {/* Modifier column */}
            <div className="border-l border-line pl-4">
              <span className="text-xs font-medium text-ink-muted block mb-1">Modifier</span>
              <div className="space-y-1">
                {MODIFIER_GROUPS.map((group, i) => (
                  <div key={group.label}>
                    {i > 0 && <div className="border-t border-zinc-100 my-1.5" />}
                    <div className="flex flex-wrap gap-1">
                      {group.options.map(m => (
                        <button key={m} type="button"
                          onClick={() => {
                            setTypedModifier(false)
                            if (m === draft.modifier) {
                              setDraft(d => ({ ...d, modifier: '' }))
                            } else {
                              setDraft(d => ({ ...d, modifier: m }))
                            }
                          }}
                          className={`text-xs font-medium rounded-full px-2.5 py-0.5 border transition-colors ${
                            m === draft.modifier
                              ? 'bg-surface-inverse text-white border-transparent hover:bg-zinc-700'
                              : 'border-line text-ink-secondary hover:border-zinc-500 hover:text-ink'
                          }`}>
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="border-t border-zinc-100 pt-1.5">
                  <input
                    value={typedModifier ? draft.modifier : ''}
                    onChange={e => { setTypedModifier(true); setDraft(d => ({ ...d, modifier: e.target.value })) }}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); setActiveField(null) } }}
                    placeholder="or type…"
                    className={`text-xs rounded-full border px-2.5 py-0.5 w-full focus:outline-none transition-colors ${typedModifier && draft.modifier ? 'bg-surface-inverse text-white border-transparent' : 'border-dashed border-line-strong text-ink-secondary'}`}
                    data-1p-ignore autoComplete="off"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
        {activeField === 'food' && (
          <div className="space-y-2">
            <input
              autoFocus
              value={foodSearchQuery}
              onChange={e => { if (showTree) setShowTree(false); setFoodSearchQuery(e.target.value) }}
              placeholder="Search food item…"
              className={`${inputCls} w-72`}
              data-1p-ignore autoComplete="off"
            />
            {searchResults.length > 0 && !showTree && (
              <div className="flex flex-wrap gap-1.5">
                {searchResults.map(result => {
                  if (result.kind === 'part') {
                    const { part } = result
                    // eslint-disable-next-line eqeqeq
                    const parentItem = allItems.find(i => i.id == part.itemId)
                    const path = parentItem ? getPath(parentItem) : null
                    // eslint-disable-next-line eqeqeq
                    const isSelected = draft.itemId == part.itemId && draft.variantText === part.name
                    return (
                      <button key={`part-${part.name}`} type="button"
                        onClick={() => {
                          setDraft(d => ({ ...d, itemId: part.itemId, itemName: part.itemName, variantText: part.name }))
                          setFoodSearchQuery('')
                          setActiveField(null)
                        }}
                        className={`text-xs rounded-full border px-3 py-1 transition-colors ${isSelected ? 'bg-surface-inverse text-white border-transparent' : 'bg-white text-ink-secondary border-line hover:border-line-inverse hover:text-ink'}`}>
                        {part.name}
                        <span className="text-ink-subtle ml-1.5">
                          ({part.itemName}){path && ` — ${path}`}
                        </span>
                      </button>
                    )
                  }
                  const { item } = result
                  // eslint-disable-next-line eqeqeq
                  const isSelected = item.id == draft.itemId
                  return (
                    <button key={`item-${item.id}`} type="button"
                      onClick={() => {
                        setDraft(d => ({ ...d, itemId: item.id, itemName: item.name, variantText: d.variantText.trim().toLowerCase() === item.name.toLowerCase() ? '' : d.variantText }))
                        setFoodSearchQuery('')
                        setActiveField(null)
                      }}
                      className={`text-xs rounded-full border px-3 py-1 transition-colors ${
                        isSelected ? 'bg-surface-inverse text-white border-transparent' : 'bg-white text-ink-secondary border-line hover:border-line-inverse hover:text-ink'
                      }`}>
                      {item.name}
                      {getPath(item) && <span className="text-ink-subtle ml-1.5">— {getPath(item)}</span>}
                    </button>
                  )
                })}
                <button type="button" onClick={() => setShowTree(true)}
                  className="text-xs rounded-full border border-dashed border-line-strong px-3 py-1 text-ink-subtle hover:border-zinc-500 hover:text-ink-secondary transition-colors">
                  + New
                </button>
              </div>
            )}
            {foodSearchQuery.trim().length >= 2 && searchResults.length === 0 && !showTree && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-ink-subtle">No matches</span>
                <button type="button" onClick={() => setShowTree(true)}
                  className="text-xs rounded-full border border-dashed border-line-strong px-3 py-1 text-ink-subtle hover:border-zinc-500 hover:text-ink-secondary transition-colors">
                  + Create new food item
                </button>
              </div>
            )}
            {showTree && (
              <QuickCreateItem
                allItems={allItems}
                allParts={allParts}
                initialName={draft.variantText.trim() || foodSearchQuery}
                onCreated={item => { setDraft(d => ({ ...d, itemId: item.id, itemName: item.name, variantText: d.variantText.trim().toLowerCase() === item.name.toLowerCase() ? '' : d.variantText })); setFoodSearchQuery(''); setShowTree(false); setActiveField(null) }}
                onCancel={() => setShowTree(false)}
              />
            )}
            <div className="pt-1 border-t border-line">
              <input
                ref={variantTextRef}
                value={draft.variantText}
                onChange={e => setDraft(d => ({ ...d, variantText: e.target.value }))}
                onBlur={handleVariantTextBlur}
                placeholder="variant text (overrides item name in display)"
                className={`${inputCls} w-full text-xs`}
                data-1p-ignore autoComplete="off"
              />
            </div>
          </div>
        )}
      </>
    )
  }

  if (mode === 'panel') {
    const activeCls = 'ring-1 ring-ring-subtle ring-offset-1 rounded-full'
    return (
      <div className="space-y-2">
        <DraftPreview draft={draft} qtyDisplay={qtyDisplay} contained onAmountClick={handlePreviewAmountClick} onFoodClick={handlePreviewFoodClick} />
        <div className="flex flex-wrap gap-x-3 gap-y-1.5 items-center">
          <button type="button" onClick={() => toggle('amount')}
            className={`${amountDisplay ? pillCls : placeholderCls}${activeField === 'amount' ? ` ${activeCls}` : ''}`}>
            {amountDisplay || 'Amount'}
          </button>
          {draft.itemId !== null && pillName !== null ? (
            <button type="button" onClick={handleFoodPillClick}
              className={`${pillCls}${activeField === 'food' ? ` ${activeCls}` : ''}`}>
              {pillName}
            </button>
          ) : (
            <button type="button" onClick={() => toggle('food')}
              className={`${placeholderCls}${activeField === 'food' ? ` ${activeCls}` : ''}`}>
              Food item
            </button>
          )}
          <input
            value={draft.note}
            onChange={e => setDraft(d => ({ ...d, note: e.target.value }))}
            onFocus={() => setActiveField(null)}
            placeholder="Note"
            className={`${inputCls} w-28 text-xs`}
            data-1p-ignore autoComplete="off"
          />
          <div className="flex items-center gap-2 ml-auto">
            <button type="button" onClick={handleSave}
              disabled={isPending || !draft.itemId || !isDirty}
              className="text-xs font-medium text-ink hover:underline disabled:opacity-50">
              {isPending ? 'Saving…' : 'Save'}
            </button>
            <button type="button" onClick={onCancel} className="text-xs text-ink-subtle hover:underline">Cancel</button>
            {onDelete && (
              <button type="button" onClick={onDelete}
                className="text-xs text-ink-subtle hover:text-danger-ink transition-colors">
                Delete
              </button>
            )}
          </div>
        </div>
        {(activeField || error) && (
          <div className="border border-line rounded-lg p-3 bg-surface-subtle">
            {renderExpansion()}
          </div>
        )}
      </div>
    )
  }

  // Grid mode: cells rendered as direct grid children
  return (
    <>
      {/* Preview row */}
      <DraftPreview draft={draft} qtyDisplay={qtyDisplay} />

      {/* Cell 1-3: Amount (count · quantity · modifier) */}
      <div className={`col-span-3 py-0.5${activeField === 'amount' ? ` ${tabCls}` : ` ${inactiveTabCls}`}`}>
        {amountDisplay ? (
          <button type="button" onClick={() => toggle('amount')} className={pillCls}>{amountDisplay}</button>
        ) : (
          <button type="button" onClick={() => toggle('amount')} className={placeholderCls}>Amount</button>
        )}
      </div>

      {/* Cell 4: Food item */}
      <div className={`py-0.5${activeField === 'food' ? ` ${tabCls}` : ` ${inactiveTabCls}`}`}>
        {draft.itemId !== null && pillName !== null ? (
          <button type="button" onClick={handleFoodPillClick} className={pillCls}>
            {pillName}
          </button>
        ) : (
          <button type="button" onClick={() => toggle('food')} className={`${placeholderCls} text-left truncate w-full`}>
            Food item
          </button>
        )}
      </div>

      {/* Cell 5: Note */}
      <div className="py-0.5">
        <input
          value={draft.note}
          onChange={e => setDraft(d => ({ ...d, note: e.target.value }))}
          onFocus={() => setActiveField(null)}
          placeholder="Note"
          className={`${inputCls} w-28 text-xs`}
          data-1p-ignore autoComplete="off"
        />
      </div>

      {/* Cell 6: Save / Cancel / Delete */}
      <div className="py-0.5 flex gap-2 items-center">
        <button type="button" onClick={handleSave}
          disabled={isPending || !draft.itemId || !isDirty}
          className="text-xs font-medium text-ink hover:underline disabled:opacity-50">
          {isPending ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={onCancel} className="text-xs text-ink-subtle hover:underline">Cancel</button>
        {onDelete && (
          <button type="button" onClick={onDelete}
            className="text-xs text-ink-subtle hover:text-danger-ink transition-colors ml-auto">
            Delete
          </button>
        )}
      </div>

      {/* Expansion — spans full grid width */}
      {(activeField || error) && (
        <div className="col-span-full border border-line rounded-lg p-3 mt-1 bg-surface-subtle">
          {renderExpansion()}
          <div className="pt-1 border-t border-line mt-1">
            <input
              value={draft.variantText}
              onChange={e => setDraft(d => ({ ...d, variantText: e.target.value }))}
              onBlur={handleVariantTextBlur}
              placeholder="variant text (overrides item name in display)"
              className={`${inputCls} w-full text-xs`}
              data-1p-ignore autoComplete="off"
            />
          </div>
        </div>
      )}
    </>
  )
}


export function NewTextIngredientRow({ onSave, onCancel, isPending }: {
  onSave: (name: string) => void
  onCancel: () => void
  isPending: boolean
}) {
  const [text, setText] = useState('')
  return (
    <>
      <div />
      <div />
      <div />
      <div />
      <div className="py-0.5">
        <input autoFocus value={text} onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (text.trim()) onSave(text.trim()) } }}
          placeholder="e.g. salt and pepper to taste"
          className={`${inputCls} w-full text-sm`}
          data-1p-ignore autoComplete="off" />
      </div>
      <div />
      <div className="py-0.5 flex gap-2">
        <button type="button" onClick={() => { if (text.trim()) onSave(text.trim()) }}
          disabled={isPending || !text.trim()}
          className="text-xs font-medium text-ink hover:underline disabled:opacity-50">
          {isPending ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={onCancel} className="text-xs text-ink-subtle hover:underline">Cancel</button>
      </div>
    </>
  )
}
