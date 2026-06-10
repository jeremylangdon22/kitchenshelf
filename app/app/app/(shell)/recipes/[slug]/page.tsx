'use client'

import { useState, useEffect, useMemo, Fragment } from 'react'
import ReactMarkdown from 'react-markdown'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { trpc } from '../../../../lib/trpc'
import { toRecipeSlug, uidFromRecipeSlug } from '../../../../lib/recipe-slug'
import { IngredientForm, displayQuantity, parseFraction, type IngredientDraft } from './_components/ingredient-form'
import { splitIngredientLabel, pickBoldForm } from './_components/ingredient-label'
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

function StepEditor({
  value, onChange, placeholder,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  const minHeight = typeof window !== 'undefined' ? Math.round(window.innerHeight / 3) : 300
  return (
    <textarea
      autoFocus
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full resize-none rounded border border-line px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-ring font-mono"
      style={{ minHeight }}
    />
  )
}

function SortableStepRow({ step, stepNumber, onEdit, onEditSection, isImported = false, onDelete }: {
  step: { id: number; kind: string; instruction: string; note: string | null }
  stepNumber: number
  onEdit: () => void
  onEditSection: () => void
  isImported?: boolean
  onDelete?: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: step.id })

  if (step.kind === 'section') {
    return (
      <div
        ref={setNodeRef}
        style={{ transform: CSS.Transform.toString(transform), transition }}
        className={`flex items-center gap-2 group/row${isDragging ? ' opacity-40' : ''}`}
      >
        <span className="cursor-grab active:cursor-grabbing text-ink-faint hover:text-ink-muted transition-colors select-none"
          {...attributes} {...listeners}>⠿</span>
        <span className="text-xs text-ink-subtle flex-1">{step.instruction}</span>
        <span className="opacity-0 group-hover/row:opacity-100 transition-opacity">
          <button onClick={onEditSection} className="text-xs text-ink-subtle hover:text-ink-secondary">Edit</button>
        </span>
      </div>
    )
  }

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-start gap-2 group/row${isDragging ? ' opacity-40' : ''}`}
    >
      <span className="cursor-grab active:cursor-grabbing text-ink-faint hover:text-ink-muted transition-colors select-none shrink-0 mt-0.5"
        {...attributes} {...listeners}>⠿</span>
      <span className="text-xs text-ink-subtle shrink-0 mt-0.5 w-5">{stepNumber}.</span>
      <div className="flex-1">
        <div className={`prose prose-sm max-w-none ${isImported ? 'text-imported-ink' : 'text-ink'}`}><ReactMarkdown>{step.instruction}</ReactMarkdown></div>
        {step.note && <p className="text-xs text-ink-subtle mt-0.5">{step.note}</p>}
      </div>
      <span className="mt-0.5">
        <span className="opacity-0 group-hover/row:opacity-100 transition-opacity flex items-center gap-2">
          <button onClick={onEdit} className="text-xs text-ink-subtle hover:text-ink-secondary">Edit</button>
          {isImported && onDelete && (
            <button onClick={onDelete} className="text-ink-faint hover:text-danger-ink transition-colors" title="Remove">✕</button>
          )}
        </span>
      </span>
    </div>
  )
}

function ingredientDisplayName(ing: {
  name: string
  item_name: string | null
  item_ingredient_singular_name: string | null
  count: number | null
  quantity: number | null
  unit_name: string | null
}): string {
  if (!ing.item_name) return ing.name
  const noUnit = ing.unit_name === null
  const amount = ing.count ?? ing.quantity ?? 0
  if (noUnit && amount > 1) return ing.item_name
  if (ing.item_ingredient_singular_name) return ing.item_ingredient_singular_name
  return ing.item_name
}

// Renders variantText with the canonical item name (or part name) portion bolded.
// Uses item/part singular names to avoid adding a spurious plural 's' when the
// source text uses the singular form (e.g. "1 Onion" with catalog item "Onions").
// For precise matches (no variantText), renders the display name plainly.
function ingredientLabel(
  variantText: string | null,
  itemName: string | null,
  itemSingularName: string | null | undefined,
  displayName: string,
  partName?: string | null,
  partSingularName?: string | null,
): React.ReactNode {
  if (!variantText) return <strong className="font-semibold">{displayName}</strong>
  const boldTarget = partName ?? itemName
  if (!boldTarget) return variantText
  const singularTarget = partSingularName ?? itemSingularName
  const parts = splitIngredientLabel(variantText, boldTarget)
  if (parts.length === 1) return variantText
  return <>{parts.map((p, i) => i % 2 === 1 ? <strong key={i} className="font-semibold">{pickBoldForm(p, boldTarget, singularTarget)}</strong> : p)}</>
}

const SIZE_MODIFIERS = new Set(['small', 'medium', 'large', 'extra-large', 'jumbo'])

function displayModifier(modifier: string, count: number | null, unitByModifier: Map<string, { name: string; pluralName: string }>): string {
  if (count === null) return modifier
  if (SIZE_MODIFIERS.has(modifier)) return modifier
  const unit = unitByModifier.get(modifier)
  if (!unit) return modifier
  return count > 1 ? unit.pluralName : unit.name
}

function SortableIngredientRow({ ing, onEdit, onEditDivider, isImported = false, onDelete, referenceLine, showSource = false, isEditing = false, partName = null, partSingularName = null, unitByModifier }: {
  ing: {
    id: number
    count: number | null
    quantity: number | null
    unit_name: string | null
    unit_plural_name: string | null
    modifier: string | null
    variant_text: string | null
    item_name: string | null
    item_ingredient_singular_name: string | null
    name: string
    note: string | null
    kind: string
  }
  onEdit: () => void
  onEditDivider: () => void
  isImported?: boolean
  onDelete?: () => void
  referenceLine?: string | null
  showSource?: boolean
  isEditing?: boolean
  partName?: string | null
  partSingularName?: string | null
  unitByModifier: Map<string, { name: string; pluralName: string }>
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: ing.id })

  if (ing.kind === 'section') {
    return (
      <div
        ref={setNodeRef}
        style={{ transform: CSS.Transform.toString(transform), transition }}
        className={`col-span-full grid grid-cols-subgrid items-center group/row${isDragging ? ' opacity-40' : ''}`}
      >
        <span className="py-1 flex items-center cursor-grab active:cursor-grabbing text-ink-faint hover:text-ink-muted transition-colors select-none"
          {...attributes} {...listeners}>⠿</span>
        <div className="col-span-6 py-1">
          <span className="text-xs text-ink-subtle">{ing.name}</span>
        </div>
        <span className="py-1 opacity-0 group-hover/row:opacity-100 transition-opacity">
          <button onClick={onEditDivider} className="text-xs text-ink-subtle hover:text-ink-secondary">Edit</button>
        </span>
      </div>
    )
  }

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`col-span-full grid grid-cols-subgrid items-baseline group/row${isDragging ? ' opacity-40' : ''}${isEditing ? ' opacity-60' : ''}`}
    >
      <span className={`py-0.5 flex items-center select-none ${isEditing ? 'text-ink-faint cursor-default' : 'cursor-grab active:cursor-grabbing text-ink-faint hover:text-ink-muted transition-colors'}`}
        {...(isEditing ? {} : { ...attributes, ...listeners })}>⠿</span>
      <span onClick={onEdit} className={`text-sm py-0.5 cursor-pointer ${isImported ? 'text-imported-ink-subtle' : 'text-ink-muted'}`}>{ing.count ?? ''}</span>
      <span onClick={onEdit} className={`text-sm py-0.5 cursor-pointer ${isImported ? 'text-imported-ink-subtle' : 'text-ink-muted'}`}>
        {(ing.quantity != null || ing.unit_name) ? displayQuantity(ing.quantity, ing.unit_name, ing.unit_plural_name) : ''}
      </span>
      <span onClick={onEdit} className={`text-sm py-0.5 cursor-pointer ${isImported ? 'text-imported-ink-subtle' : 'text-ink-muted'}`}>
        {ing.modifier ? displayModifier(ing.modifier, ing.count, unitByModifier) : ''}
      </span>
      <span onClick={onEdit} className={`text-sm py-0.5 col-span-2 cursor-pointer ${isImported ? 'text-imported-ink' : 'text-ink'}`}>
        {ingredientLabel(ing.variant_text, ing.item_name, ing.item_ingredient_singular_name, ingredientDisplayName(ing), partName, partSingularName)}
        {showSource && referenceLine && (
          <span className="block text-xs text-ink-subtle font-normal">Source: {referenceLine}</span>
        )}
      </span>
      <span onClick={onEdit} className={`text-xs text-ink-subtle py-0.5 break-words cursor-pointer`}>{ing.note ?? ''}</span>
      <span className="py-0.5">
        {isEditing ? (
          <button onClick={onEdit} className="text-xs text-ink-faint">Close</button>
        ) : (
          <span className="opacity-0 group-hover/row:opacity-100 transition-opacity flex items-center gap-2">
            <button onClick={onEdit} className="text-xs text-ink-subtle hover:text-ink-secondary">Edit</button>
            {isImported && onDelete && (
              <button onClick={onDelete} className="text-ink-faint hover:text-danger-ink transition-colors" title="Remove">✕</button>
            )}
          </span>
        )}
      </span>
    </div>
  )
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export default function RecipePage() {
  const { slug } = useParams<{ slug: string }>()
  const uid = uidFromRecipeSlug(slug)
  const router = useRouter()
  const searchParams = useSearchParams()
  const [mode, setMode] = useState<'preview' | 'edit'>(() =>
    searchParams.get('mode') === 'edit' ? 'edit' : 'preview'
  )

  async function handleBlockedRefPdfUpload(file: File) {
    if (!blockedRef) return
    setPdfUploading(true)
    try {
      const pdfBase64 = await fileToBase64(file)
      await attachPdf.mutateAsync({ externalUid: blockedRef.external_uid, pdfFilename: file.name, pdfBase64 })
      importFromReference.mutate({ recipeExternalUid: uid, referenceExternalUid: blockedRef.external_uid })
    } finally {
      setPdfUploading(false)
    }
  }

  function toggleMode() {
    const next = mode === 'preview' ? 'edit' : 'preview'
    setMode(next)
    router.replace(next === 'edit' ? `/recipes/${slug}?mode=edit` : `/recipes/${slug}`)
  }

  const { data: recipe, isLoading, error, refetch } = trpc.recipe.get.useQuery({ externalUid: uid })
  const { data: units = [] }        = trpc.recipe.listUnits.useQuery()
  const { data: allItems = [] }     = trpc.recipe.listAllItems.useQuery()
  const { data: rawParts = [] }     = trpc.recipe.listItemParts.useQuery()
  const allParts = useMemo(
    () => rawParts.map(p => ({ name: p.name, ingredientSingularName: p.ingredient_singular_name, itemId: p.item_id, itemName: p.item_name })),
    [rawParts],
  )
  const unitByModifier = useMemo(
    () => {
      const map = new Map<string, { name: string; pluralName: string }>()
      for (const u of units) {
        const entry = { name: u.name, pluralName: u.plural_name }
        map.set(u.name, entry)
        map.set(u.plural_name, entry)
      }
      return map
    },
    [units],
  )

  const [importingReference, setImportingReference]   = useState(false)
  const [blockedRef, setBlockedRef]                   = useState<{ external_uid: string; url: string | null; title: string | null } | null>(null)
  const [pdfUploading, setPdfUploading]               = useState(false)
  const attachPdf = trpc.reference.attachPdf.useMutation()
  const [importedIngIds, setImportedIngIds]             = useState<Set<number>>(new Set())
  const [importedStepIds, setImportedStepIds]           = useState<Set<number>>(new Set())
  const { data: references = [] } = trpc.reference.list.useQuery(undefined, { enabled: importingReference })
  const clearImportedLines = trpc.recipe.clearImportedLines.useMutation({
    onSuccess: () => { setImportedIngIds(new Set()); setImportedStepIds(new Set()); refetch() },
  })

  const importFromReference = trpc.recipe.importFromReference.useMutation({
    onSuccess: ({ ingredientIds, stepIds }, { referenceExternalUid }) => {
      if (ingredientIds.length === 0 && stepIds.length === 0) {
        const ref = references.find(r => r.external_uid === referenceExternalUid) ?? null
        setBlockedRef(ref)
        return
      }
      setBlockedRef(null)
      setImportedIngIds(new Set(ingredientIds))
      setImportedStepIds(new Set(stepIds))
      setImportingReference(false)
      refetch()
    },
  })

  const update           = trpc.recipe.update.useMutation({ onSuccess: () => refetch() })
  const deleteRecipe     = trpc.recipe.delete.useMutation({ onSuccess: () => router.push('/recipes') })
  const { data: groceryRecipeUids } = trpc.grocery.listRecipeUids.useQuery()
  const isOnGroceryList = groceryRecipeUids?.includes(uid) ?? false
  const groceryUtils = trpc.useUtils()
  const addToGrocery      = trpc.grocery.addRecipe.useMutation({ onSuccess: () => groceryUtils.grocery.listRecipeUids.invalidate() })
  const removeFromGrocery = trpc.grocery.removeRecipe.useMutation({ onSuccess: () => groceryUtils.grocery.listRecipeUids.invalidate() })
  const addIngredient    = trpc.recipe.addIngredient.useMutation({ onSuccess: () => { refetch(); setAddingIngredient(false) } })
  const updateIngredient = trpc.recipe.updateIngredient.useMutation({
    onMutate: vars => console.debug('[mut] updateIngredient executing', vars),
    onError: err => console.debug('[mut] updateIngredient error', err),
    onSettled: () => console.debug('[mut] updateIngredient settled'),
  })
  const deleteIngredient = trpc.recipe.deleteIngredient.useMutation({ onSuccess: () => refetch() })
  const addStep          = trpc.recipe.addStep.useMutation({ onSuccess: () => { refetch(); setAddingStep(false); setNewStepInstruction(''); setNewStepNote('') } })
  const addStepSection   = trpc.recipe.addStepSection.useMutation({ onSuccess: () => { refetch(); setAddingStepSection(false); setNewStepSectionLabel('') } })
  const updateStep       = trpc.recipe.updateStep.useMutation({ onSuccess: () => { refetch(); setEditingStep(null) } })
  const updateStepSection = trpc.recipe.updateStepSection.useMutation({ onSuccess: () => { refetch(); setEditingStepSectionId(null) } })
  const deleteStep       = trpc.recipe.deleteStep.useMutation({ onSuccess: () => refetch() })
  const reorderSteps     = trpc.recipe.reorderSteps.useMutation({ onSuccess: () => { setStepOrder([]); refetch() } })
  const addDivider    = trpc.recipe.addDivider.useMutation({ onSuccess: () => { refetch(); setAddingSection(false) } })
  const updateDivider = trpc.recipe.updateDivider.useMutation({ onSuccess: () => { refetch(); setEditingDividerId(null) } })
  const reorderIngredients = trpc.recipe.reorderIngredients.useMutation({
    onSuccess: () => { setIngredientOrder([]); refetch() }
  })
  const removePhoto = trpc.recipe.removePhoto.useMutation({ onSuccess: () => refetch() })

  const [title, setTitle]                           = useState('')
  const [editingTitle, setEditingTitle]             = useState(() => searchParams.get('new') === '1')
  const [showSource, setShowSource]                 = useState(false)
  const [addingIngredient, setAddingIngredient]     = useState(false)
  const [addingSection, setAddingSection]           = useState(false)
  const [editingIngredient, setEditingIngredient]   = useState<number | null>(null)
  const [editingStep, setEditingStep]               = useState<number | null>(null)
  const [editStepInstruction, setEditStepInstruction] = useState('')
  const [editStepNote, setEditStepNote]             = useState('')
  const [addingStep, setAddingStep]                 = useState(false)
  const [addingStepSection, setAddingStepSection]   = useState(false)
  const [newStepInstruction, setNewStepInstruction] = useState('')
  const [newStepNote, setNewStepNote]               = useState('')
  const [newStepSectionLabel, setNewStepSectionLabel] = useState('')
  const [stepOrder, setStepOrder]                   = useState<number[]>([])
  const [editingStepSectionId, setEditingStepSectionId] = useState<number | null>(null)
  const [editingStepSectionLabel, setEditingStepSectionLabel] = useState('')
  const [confirmDelete, setConfirmDelete]           = useState(false)
  const [ingredientOrder, setIngredientOrder]       = useState<number[]>([])
  const [editingDividerId, setEditingDividerId]     = useState<number | null>(null)
  const [editingDividerLabel, setEditingDividerLabel] = useState('')
  const [newSectionLabel, setNewSectionLabel]       = useState('')
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  useEffect(() => { if (recipe) setTitle(recipe.title) }, [recipe?.title])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { updateIngredient.reset() }, [editingIngredient])

  if (isLoading) return <div className="p-8 text-ink-subtle text-sm">Loading…</div>
  if (error || !recipe) return <div className="p-8 text-danger-ink text-sm">Recipe not found.</div>

  const inputCls = 'rounded border border-line px-2 py-1 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-ring'

  type Ingredient = typeof recipe.ingredients[0]

  // Units that double as modifiers — the Amount picker represents these as count + modifier
  // rather than quantity + unit, since they have no picker row in UNIT_ROW_DEFS.
  const MODIFIER_STYLE_UNITS = new Set(['bunch', 'sprig', 'stalk', 'pinch', 'dash', 'handful', 'clove', 'slice', 'piece', 'can'])

  function ingredientToDraft(ing: Ingredient): IngredientDraft {
    if (ing.unit_name && MODIFIER_STYLE_UNITS.has(ing.unit_name)) {
      // Normalize quantity+unit → count+modifier so the picker pills select correctly.
      const countVal = ing.count ?? ing.quantity
      return {
        name: ing.name,
        itemId: ing.item_id,
        itemName: ing.item_name,
        count: countVal != null ? String(countVal) : '',
        quantity: '',
        unitId: null,
        unitName: null,
        unitPluralName: null,
        modifier: ing.unit_name,
        variantText: ing.variant_text ?? '',
        note: ing.note ?? '',
      }
    }
    return {
      name: ing.name,
      itemId: ing.item_id,
      itemName: ing.item_name,
      count: ing.count != null ? String(ing.count) : '',
      quantity: ing.quantity != null ? String(ing.quantity) : '',
      unitId: ing.unit_id,
      unitName: ing.unit_name,
      unitPluralName: ing.unit_plural_name,
      modifier: ing.modifier ?? '',
      variantText: ing.variant_text ?? '',
      note: ing.note ?? '',
    }
  }

  function resolveUnitId(draft: IngredientDraft): number | null {
    if (draft.unitId !== null) return Number(draft.unitId)
    if (draft.unitName) return units.find(u => u.name === draft.unitName)?.id ?? null
    return null
  }

  function getIngredients() {
    if (!ingredientOrder.length) return recipe!.ingredients
    return ingredientOrder
      .map(id => recipe!.ingredients.find(i => i.id === id))
      .filter((i): i is Ingredient => i !== undefined)
  }

  function saveNewIngredient(draft: IngredientDraft) {
    addIngredient.mutate({
      externalUid: uid,
      itemId: draft.itemId !== null ? Number(draft.itemId) : null,
      count: draft.count ? parseInt(draft.count) : null,
      quantity: parseFraction(draft.quantity),
      unitId: resolveUnitId(draft),
      modifier: draft.modifier.trim() || null,
      variantText: draft.variantText.trim() || null,
      note: draft.note.trim() || null,
    })
  }

  function saveIngredientEdit(id: number, draft: IngredientDraft) {
    console.debug('[save] saveIngredientEdit called for id', id)
    updateIngredient.mutate({
      id: Number(id), externalUid: uid,
      itemId: draft.itemId !== null ? Number(draft.itemId) : null,
      count: draft.count ? parseInt(draft.count) : null,
      quantity: parseFraction(draft.quantity),
      unitId: resolveUnitId(draft),
      modifier: draft.modifier.trim() || null,
      variantText: draft.variantText.trim() || null,
      note: draft.note.trim() || null,
    }, {
      onSuccess: () => { refetch(); setEditingIngredient(prev => prev === id ? null : prev) },
    })
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const ingredients = getIngredients()
    const oldIndex = ingredients.findIndex(i => i.id === active.id)
    const newIndex = ingredients.findIndex(i => i.id === over.id)
    const reordered = arrayMove(ingredients, oldIndex, newIndex)
    setIngredientOrder(reordered.map(i => i.id))
    reorderIngredients.mutate({ externalUid: uid, ids: reordered.map(i => Number(i.id)) })
  }

  type Step = typeof recipe.steps[0]

  function getSteps() {
    if (!stepOrder.length) return recipe!.steps
    return stepOrder
      .map(id => recipe!.steps.find(s => s.id === id))
      .filter((s): s is Step => s !== undefined)
  }

  function handleStepDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const steps = getSteps()
    const oldIndex = steps.findIndex(s => s.id === active.id)
    const newIndex = steps.findIndex(s => s.id === over.id)
    const reordered = arrayMove(steps, oldIndex, newIndex)
    setStepOrder(reordered.map(s => s.id))
    reorderSteps.mutate({ externalUid: uid, ids: reordered.map(s => Number(s.id)) })
  }

  return (
    <div className="p-8 max-w-2xl">
      <div className="flex items-center justify-between mb-6">
        <Link
          href={searchParams.get('from') === 'shop' ? '/shop' : searchParams.get('from') === 'grocery' ? '/grocery' : '/recipes'}
          className="text-xs text-ink-subtle hover:text-ink"
        >
          {searchParams.get('from') === 'shop' ? '← Back to Shopping List' : searchParams.get('from') === 'grocery' ? '← My Grocery List' : '← My Recipes'}
        </Link>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-line p-0.5 text-xs font-medium">
            <button
              onClick={() => update.mutate({ externalUid: uid, status: 'draft' })}
              disabled={update.isPending}
              className={`px-3 py-1 rounded transition-colors disabled:opacity-50 ${recipe.status !== 'ready' ? 'bg-surface-inverse text-white' : 'text-ink-muted hover:text-ink'}`}
            >Draft</button>
            <button
              onClick={() => update.mutate({ externalUid: uid, status: 'ready' })}
              disabled={update.isPending}
              className={`px-3 py-1 rounded transition-colors disabled:opacity-50 ${recipe.status === 'ready' ? 'bg-success text-white' : 'text-ink-muted hover:text-ink'}`}
            >Ready</button>
          </div>
          <button
            onClick={toggleMode}
            className={`text-xs px-3 py-1 rounded-full font-medium transition-colors ${
              mode === 'edit'
                ? 'bg-surface-inverse text-white hover:bg-zinc-700'
                : 'bg-surface-raised text-ink-secondary hover:bg-zinc-200'
            }`}
          >
            {mode === 'preview' ? 'Edit' : 'Preview'}
          </button>
        </div>
      </div>

      {/* Title */}
      <div className="mb-8">
        {mode === 'preview' ? (
          <h1 className="text-xl font-semibold text-ink">{recipe.title}</h1>
        ) : editingTitle ? (
          <form onSubmit={e => {
            e.preventDefault()
            if (title.trim()) {
              update.mutate({ externalUid: uid, title: title.trim() })
              setEditingTitle(false)
              if (searchParams.get('new') === '1') router.replace(`/recipes/${toRecipeSlug(title.trim(), uid)}?mode=edit`)
            }
          }} className="flex items-center gap-2">
            <input autoFocus value={title} onChange={e => setTitle(e.target.value)}
              placeholder="Recipe title"
              className={`${inputCls} text-xl font-semibold flex-1`} data-1p-ignore autoComplete="off" />
            <button type="submit" disabled={update.isPending}
              className="text-xs font-medium text-ink hover:underline disabled:opacity-50">Save</button>
            <button type="button" onClick={() => { setTitle(recipe.title); setEditingTitle(false); setConfirmDelete(false) }}
              className="text-xs text-ink-subtle hover:underline">Cancel</button>
            {confirmDelete ? (
              <>
                <span className="text-xs text-ink-subtle ml-2">Delete?</span>
                <button type="button" onClick={() => deleteRecipe.mutate({ externalUid: uid })} disabled={deleteRecipe.isPending}
                  className="text-xs text-danger-ink hover:text-red-800 font-medium disabled:opacity-50">Yes</button>
                <button type="button" onClick={() => setConfirmDelete(false)}
                  className="text-xs text-ink-subtle hover:underline">No</button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)}
                className="text-xs text-ink-faint hover:text-danger-ink transition-colors ml-2">Delete</button>
            )}
          </form>
        ) : (
          <div className="flex items-center gap-3 group">
            <h1 className="text-xl font-semibold text-ink">{recipe.title}</h1>
            <button onClick={() => setEditingTitle(true)}
              className="text-xs text-ink-faint hover:text-ink-secondary opacity-0 group-hover:opacity-100 transition-opacity">
              Edit
            </button>
          </div>
        )}
      </div>

      {/* Source links */}
      {recipe.sources && recipe.sources.length > 0 && (
        <div className="mb-4 -mt-4 flex items-center gap-3 flex-wrap">
          {recipe.sources.map((s, i) => {
            const href = s.url ?? s.source_url
            const label = s.title ?? href ?? 'Original recipe'
            return (
              <Fragment key={i}>
                {href && (
                  <a href={href} target="_blank" rel="noopener noreferrer"
                    className="text-xs text-ink-subtle hover:text-ink-secondary inline-flex items-center gap-1">
                    <span>↗</span><span>{label}</span>
                  </a>
                )}
                {s.pdf_filename && (
                  <a href={`/api/reference/${s.external_uid}/pdf`} target="_blank" rel="noopener noreferrer"
                    className="text-xs text-ink-subtle bg-surface-raised rounded px-1.5 py-0.5 hover:bg-surface-hover">
                    PDF
                  </a>
                )}
              </Fragment>
            )
          })}
        </div>
      )}

      {/* Photos */}
      {recipe.photos && recipe.photos.length > 0 && (
        <div className="mb-6 -mt-2">
          {mode === 'edit' ? (
            <div className="flex gap-2 flex-wrap">
              {recipe.photos.map(photo => (
                <div key={photo.id} className="relative group/photo">
                  <img src={photo.url} alt="" className="h-16 w-16 object-cover rounded border border-line" onError={e => { (e.target as HTMLImageElement).style.display = 'none' }} />
                  <button
                    onClick={() => removePhoto.mutate({ photoId: photo.id })}
                    disabled={removePhoto.isPending}
                    className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-surface-inverse text-white text-xs leading-none flex items-center justify-center opacity-0 group-hover/photo:opacity-100 transition-opacity disabled:opacity-50"
                  >✕</button>
                  {photo.credit && (
                    <p className="text-xs text-ink-faint mt-1 max-w-16 truncate" title={photo.credit}>{photo.credit}</p>
                  )}
                </div>
              ))}
            </div>
          ) : (() => {
            const primary = recipe.photos.find(p => p.is_primary) ?? recipe.photos[0]
            return (
              <>
                <img
                  src={primary.url}
                  alt={recipe.title}
                  className="w-full max-h-72 object-cover rounded-lg"
                  onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
                />
                {primary.credit && (
                  <p className="text-xs text-ink-faint mt-1">{primary.credit}</p>
                )}
              </>
            )
          })()}
        </div>
      )}

      {/* Import reference */}
      {mode === 'edit' && importingReference && (
        <div className="mb-6 p-3 rounded-lg border border-line space-y-2">
          {blockedRef ? (
            <>
              <p className="text-xs text-ink-muted font-medium truncate">{blockedRef.title || blockedRef.url}</p>
              <div className="p-3 rounded-lg border border-accent-line bg-accent-surface space-y-2">
                <p className="text-xs text-accent-ink-heavy">
                  This site blocks automated access.{' '}
                  {blockedRef.url && (
                    <a href={blockedRef.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-amber-900">
                      Open the recipe
                    </a>
                  )}, print it to PDF, and upload it below.
                </p>
                <label className={`inline-block cursor-pointer text-xs font-medium text-accent-ink-strong hover:text-amber-900 ${pdfUploading || importFromReference.isPending ? 'opacity-50 pointer-events-none' : ''}`}>
                  {pdfUploading ? 'Uploading…' : importFromReference.isPending ? 'Importing…' : 'Upload PDF and import'}
                  <input
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={e => { const f = e.target.files?.[0]; if (f) handleBlockedRefPdfUpload(f) }}
                  />
                </label>
              </div>
              <div className="flex items-center gap-3">
                <button onClick={() => setBlockedRef(null)} className="text-xs text-ink-subtle hover:text-ink-secondary">
                  Choose a different reference
                </button>
                <button onClick={() => { setImportingReference(false); setBlockedRef(null) }} className="text-xs text-ink-subtle hover:text-ink-secondary">
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-xs text-ink-muted">Select a reference to import lines from:</p>
              {references.length === 0 ? (
                <p className="text-xs text-ink-subtle">No references found.</p>
              ) : (
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {references.map(ref => (
                    <button
                      key={ref.external_uid}
                      onClick={() => importFromReference.mutate({ recipeExternalUid: uid, referenceExternalUid: ref.external_uid })}
                      disabled={importFromReference.isPending}
                      className="w-full text-left text-sm text-ink hover:text-imported-ink py-1 px-2 rounded hover:bg-surface-subtle disabled:opacity-50 truncate"
                    >
                      {ref.title || ref.url}
                    </button>
                  ))}
                </div>
              )}
              {importFromReference.error && (
                <p className="text-xs text-danger-ink">{importFromReference.error.message}</p>
              )}
              <button onClick={() => { setImportingReference(false); setBlockedRef(null) }} className="text-xs text-ink-subtle hover:text-ink-secondary">
                Cancel
              </button>
            </>
          )}
        </div>
      )}

      {/* Ingredients */}
      <section className="mb-10">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-ink">Ingredients</h2>
          <div className="flex items-center gap-3">
            {mode === 'edit' && !importingReference && (
              <>
                {(importedIngIds.size > 0 || importedStepIds.size > 0) && (
                  <button
                    onClick={() => clearImportedLines.mutate({ externalUid: uid, ingredientIds: [...importedIngIds].map(Number), stepIds: [...importedStepIds].map(Number) })}
                    disabled={clearImportedLines.isPending}
                    className="text-xs text-ink-subtle hover:text-danger-ink disabled:opacity-50"
                  >
                    Clear imported lines
                  </button>
                )}
                <button
                  onClick={() => setShowSource(s => !s)}
                  className={`text-xs ${showSource ? 'text-ink-secondary' : 'text-ink-subtle hover:text-ink-secondary'}`}
                >
                  {showSource ? 'Hide sources' : 'Show sources'}
                </button>
                <button
                  onClick={() => setImportingReference(true)}
                  className="text-xs text-ink-subtle hover:text-ink-secondary"
                >
                  Import reference
                </button>
              </>
            )}
            {isOnGroceryList ? (
              <button
                onClick={() => removeFromGrocery.mutate({ recipeExternalUid: uid })}
                disabled={removeFromGrocery.isPending}
                className="text-xs text-ink-subtle hover:text-danger-ink disabled:opacity-50"
              >
                {removeFromGrocery.isPending ? 'Removing…' : '✓ On grocery list'}
              </button>
            ) : (
              <button
                onClick={() => addToGrocery.mutate({ recipeExternalUid: uid })}
                disabled={addToGrocery.isPending}
                className="text-xs text-ink-subtle hover:text-ink-secondary disabled:opacity-50"
              >
                {addToGrocery.isPending ? 'Adding…' : '+ Grocery list'}
              </button>
            )}
          </div>
        </div>
        {mode === 'preview' ? (
          <div className="space-y-0.5">
            {getIngredients().map(ing => {
              if (ing.kind === 'section') {
                return <div key={ing.id} className="text-xs text-ink-subtle pt-3 pb-1">{ing.name}</div>
              }
              const qtyNum = ing.quantity != null ? displayQuantity(ing.quantity, null) : ''
              const unitStr = ing.unit_name
                ? (ing.quantity != null && ing.quantity > 1 && ing.unit_plural_name ? ing.unit_plural_name : ing.unit_name)
                : ''
              const qtyWithUnit = [qtyNum, unitStr, ing.modifier ? displayModifier(ing.modifier, ing.count, unitByModifier) : ''].filter(Boolean).join(' ')
              const measurementStr = [
                ing.count != null ? String(ing.count) : '',
                qtyWithUnit,
              ].filter(Boolean).join(' · ')
              return (
                <div key={ing.id} className="flex gap-3 py-0.5">
                  <span className="text-sm text-ink-muted w-32 text-right shrink-0">{measurementStr}</span>
                  <div className="flex-1">
                    <span className="text-sm text-ink">
                      {(() => {
                        // eslint-disable-next-line eqeqeq
                        const part = ing.variant_text ? allParts.find(p => p.itemId == ing.item_id && ing.variant_text!.toLowerCase().includes(p.name.toLowerCase())) ?? null : null
                        return ingredientLabel(ing.variant_text, ing.item_name, ing.item_ingredient_singular_name, ingredientDisplayName(ing), part?.name ?? null, part?.ingredientSingularName ?? null)
                      })()}
                    </span>
                    {ing.note && <p className="text-xs text-ink-subtle">{ing.note}</p>}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext
            items={getIngredients().filter(i => i.id !== editingIngredient).map(i => i.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="grid grid-cols-[1rem_2.5rem_4rem_4rem_1fr_5rem_10rem_auto] gap-x-3 items-baseline mb-3">
              {getIngredients().map(ing => {
                const isEditingThis = editingIngredient === ing.id

                // Text ingredient editor — replaces display row inline
                // Section divider editor — replaces display row inline
                if (editingDividerId === ing.id) {
                  return (
                    <Fragment key={ing.id}>
                      <div />
                      <div className="col-span-full flex items-center gap-2 py-1">
                        <input autoFocus value={editingDividerLabel}
                          onChange={e => setEditingDividerLabel(e.target.value)}
                          placeholder="Section label…"
                          className={`${inputCls} flex-1 text-xs`}
                          data-1p-ignore autoComplete="off" />
                        <button onClick={() => updateDivider.mutate({ id: Number(ing.id), externalUid: uid, label: editingDividerLabel })}
                          disabled={updateDivider.isPending}
                          className="text-xs font-medium text-ink hover:underline disabled:opacity-50">Save</button>
                        <button onClick={() => setEditingDividerId(null)}
                          className="text-xs text-ink-subtle hover:underline">Cancel</button>
                        <button onClick={() => { deleteIngredient.mutate({ id: Number(ing.id), externalUid: uid }); setEditingDividerId(null) }}
                          className="text-xs text-danger-ink hover:text-red-700 ml-auto">Delete</button>
                      </div>
                    </Fragment>
                  )
                }

                // Regular ingredient row — display stays intact; editor panel expands below when editing
                return (
                  <Fragment key={ing.id}>
                    <SortableIngredientRow
                      ing={ing}
                      onEdit={() => { setEditingIngredient(isEditingThis ? null : ing.id); setEditingDividerLabel(ing.name) }}
                      onEditDivider={() => { setEditingDividerId(ing.id); setEditingDividerLabel(ing.name ?? '') }}
                      isImported={importedIngIds.has(ing.id)}
                      onDelete={() => deleteIngredient.mutate({ id: Number(ing.id), externalUid: uid })}
                      referenceLine={ing.reference_line}
                      showSource={showSource}
                      isEditing={isEditingThis}
                      // eslint-disable-next-line eqeqeq
                      partName={ing.variant_text ? allParts.find(p => p.itemId == ing.item_id && ing.variant_text!.toLowerCase().includes(p.name.toLowerCase()))?.name ?? null : null}
                      // eslint-disable-next-line eqeqeq
                      partSingularName={ing.variant_text ? allParts.find(p => p.itemId == ing.item_id && ing.variant_text!.toLowerCase().includes(p.name.toLowerCase()))?.ingredientSingularName ?? null : null}
                      unitByModifier={unitByModifier}
                    />
                    {isEditingThis && (
                      <div className="col-span-full border border-line rounded-lg px-3 py-2 mb-1">
                        <IngredientForm
                          mode="panel"
                          units={units} allItems={allItems} allParts={allParts}
                          initial={ingredientToDraft(ing)}
                          onSave={draft => saveIngredientEdit(ing.id, draft)}
                          onCancel={() => setEditingIngredient(null)}
                          onDelete={() => deleteIngredient.mutate({ id: Number(ing.id), externalUid: uid })}
                          isPending={updateIngredient.isPending}
                          error={updateIngredient.error?.message}
                        />
                      </div>
                    )}
                  </Fragment>
                )
              })}
              {addingSection && (
                <Fragment key="new-section">
                  <div />
                  <div />
                  <div />
                  <div />
                  <div />
                  <div className="py-0.5 col-span-2">
                    <input autoFocus value={newSectionLabel} onChange={e => setNewSectionLabel(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') { e.preventDefault(); addDivider.mutate({ externalUid: uid, label: newSectionLabel }) }
                        if (e.key === 'Escape') setAddingSection(false)
                      }}
                      placeholder="Section label…"
                      className={`${inputCls} w-full text-xs`}
                      data-1p-ignore autoComplete="off" />
                  </div>
                  <div className="py-0.5 flex gap-2">
                    <button onClick={() => addDivider.mutate({ externalUid: uid, label: newSectionLabel })}
                      disabled={addDivider.isPending}
                      className="text-xs font-medium text-ink hover:underline disabled:opacity-50">Save</button>
                    <button onClick={() => setAddingSection(false)}
                      className="text-xs text-ink-subtle hover:underline">Cancel</button>
                  </div>
                </Fragment>
              )}
              {!addingIngredient && !addingSection && (
                <div className="col-span-full flex flex-col gap-0.5">
                  <button onClick={() => setAddingIngredient(true)}
                    className="text-xs text-ink-subtle hover:text-ink-secondary text-left">+ Add ingredient</button>
                  <button onClick={() => { setAddingSection(true); setNewSectionLabel('') }}
                    className="text-xs text-ink-subtle hover:text-ink-secondary text-left">+ Add section</button>
                </div>
              )}
              {addingIngredient && (
                <div className="col-span-full border border-line rounded-lg px-3 py-2 mb-1">
                  <IngredientForm
                    mode="panel"
                    units={units} allItems={allItems} allParts={allParts}
                    onSave={saveNewIngredient}
                    onCancel={() => setAddingIngredient(false)}
                    isPending={addIngredient.isPending}
                  />
                </div>
              )}
            </div>
          </SortableContext>
        </DndContext>
        )}
      </section>

      {/* Directions */}
      <section className="mb-10">
        <h2 className="text-sm font-semibold text-ink mb-3">Directions</h2>
        {mode === 'preview' ? (
          <div className="space-y-4">
            {(() => {
              let stepNum = 0
              return getSteps().map(step => {
                if (step.kind === 'step') stepNum++
                const num = stepNum
                if (step.kind === 'section') {
                  return <div key={step.id} className="text-xs text-ink-subtle pt-2">{step.instruction}</div>
                }
                return (
                  <div key={step.id} className="pl-8">
                    <p className="text-xs font-medium text-ink-muted mb-1">Step {num}</p>
                    <div className="prose prose-sm max-w-none text-ink">
                      <ReactMarkdown>{step.instruction}</ReactMarkdown>
                    </div>
                    {step.note && <p className="text-xs text-ink-subtle mt-1">{step.note}</p>}
                  </div>
                )
              })
            })()}
          </div>
        ) : (
        <>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleStepDragEnd}>
          <SortableContext
            items={getSteps().filter(s => s.id !== editingStep && s.id !== editingStepSectionId).map(s => s.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-2 mb-3">
              {(() => {
                let stepNum = 0
                return getSteps().map(step => {
                  if (step.kind === 'step') stepNum++
                  const currentStepNum = stepNum

                  if (editingStepSectionId === step.id) {
                    return (
                      <div key={step.id} className="flex items-center gap-2">
                        <input autoFocus value={editingStepSectionLabel}
                          onChange={e => setEditingStepSectionLabel(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') { e.preventDefault(); updateStepSection.mutate({ id: Number(step.id), externalUid: uid, label: editingStepSectionLabel }) }
                            if (e.key === 'Escape') setEditingStepSectionId(null)
                          }}
                          placeholder="Section label…"
                          className={`${inputCls} flex-1 text-xs`}
                          data-1p-ignore autoComplete="off" />
                        <button onClick={() => updateStepSection.mutate({ id: Number(step.id), externalUid: uid, label: editingStepSectionLabel })}
                          disabled={updateStepSection.isPending}
                          className="text-xs font-medium text-ink hover:underline disabled:opacity-50">Save</button>
                        <button onClick={() => setEditingStepSectionId(null)}
                          className="text-xs text-ink-subtle hover:underline">Cancel</button>
                        <button onClick={() => { deleteStep.mutate({ id: Number(step.id), externalUid: uid }); setEditingStepSectionId(null) }}
                          className="text-xs text-danger-ink hover:text-red-700 ml-auto">Delete</button>
                      </div>
                    )
                  }

                  if (editingStep === step.id) {
                    return (
                      <div key={step.id} className="flex items-start gap-2">
                        <span className="text-xs text-ink-subtle mt-2 w-5 shrink-0">{currentStepNum}.</span>
                        <div className="flex-1 space-y-1">
                          <StepEditor value={editStepInstruction} onChange={setEditStepInstruction}
                            placeholder="Instruction" />
                          <div className="flex gap-2 items-center">
                            <input value={editStepNote} onChange={e => setEditStepNote(e.target.value)}
                              placeholder="Note (optional)" className={`${inputCls} flex-1 text-xs`}
                              data-1p-ignore autoComplete="off" />
                            <button onClick={() => {
                              if (editStepInstruction.trim())
                                updateStep.mutate({ id: Number(step.id), externalUid: uid,
                                  instruction: editStepInstruction.trim(),
                                  note: editStepNote.trim() || null })
                            }} disabled={updateStep.isPending}
                              className="text-xs font-medium text-ink hover:underline disabled:opacity-50">Save</button>
                            <button onClick={() => setEditingStep(null)}
                              className="text-xs text-ink-subtle hover:underline">Cancel</button>
                            <button onClick={() => { deleteStep.mutate({ id: Number(step.id), externalUid: uid }); setEditingStep(null) }}
                              disabled={deleteStep.isPending}
                              className="text-xs text-danger-ink hover:text-red-700 disabled:opacity-50">Delete</button>
                          </div>
                        </div>
                      </div>
                    )
                  }

                  return (
                    <SortableStepRow
                      key={step.id}
                      step={step}
                      stepNumber={currentStepNum}
                      onEdit={() => { setEditingStep(step.id); setEditStepInstruction(step.instruction); setEditStepNote(step.note ?? '') }}
                      onEditSection={() => { setEditingStepSectionId(step.id); setEditingStepSectionLabel(step.instruction) }}
                      isImported={importedStepIds.has(step.id)}
                      onDelete={() => deleteStep.mutate({ id: Number(step.id), externalUid: uid })}
                    />
                  )
                })
              })()}
            </div>
          </SortableContext>
        </DndContext>

        {addingStepSection && (
          <div className="flex items-center gap-2 mb-2">
            <input autoFocus value={newStepSectionLabel}
              onChange={e => setNewStepSectionLabel(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') { e.preventDefault(); addStepSection.mutate({ externalUid: uid, label: newStepSectionLabel }) }
                if (e.key === 'Escape') setAddingStepSection(false)
              }}
              placeholder="Section label…"
              className={`${inputCls} flex-1 text-xs`}
              data-1p-ignore autoComplete="off" />
            <button onClick={() => addStepSection.mutate({ externalUid: uid, label: newStepSectionLabel })}
              disabled={addStepSection.isPending}
              className="text-xs font-medium text-ink hover:underline disabled:opacity-50">Save</button>
            <button onClick={() => setAddingStepSection(false)}
              className="text-xs text-ink-subtle hover:underline">Cancel</button>
          </div>
        )}

        {addingStep && (
          <div className="space-y-1 mb-2">
            <StepEditor value={newStepInstruction} onChange={setNewStepInstruction}
              placeholder="Add direction…" />
            <div className="flex gap-2 items-center">
              <input value={newStepNote} onChange={e => setNewStepNote(e.target.value)}
                placeholder="Note (optional)" className={`${inputCls} flex-1 text-xs`}
                data-1p-ignore autoComplete="off" />
              <button onClick={() => {
                if (newStepInstruction.trim())
                  addStep.mutate({ externalUid: uid, instruction: newStepInstruction.trim(), note: newStepNote.trim() || null })
              }} disabled={addStep.isPending || !newStepInstruction.trim()}
                className="text-xs font-medium text-ink hover:underline disabled:opacity-50">Save</button>
              <button onClick={() => { setAddingStep(false); setNewStepInstruction(''); setNewStepNote('') }}
                className="text-xs text-ink-subtle hover:underline">Cancel</button>
            </div>
          </div>
        )}

        {!addingStep && !addingStepSection && (
          <div className="flex flex-col gap-0.5">
            <button onClick={() => setAddingStep(true)}
              className="text-xs text-ink-subtle hover:text-ink-secondary text-left">+ Add step</button>
            <button onClick={() => { setAddingStepSection(true); setNewStepSectionLabel('') }}
              className="text-xs text-ink-subtle hover:text-ink-secondary text-left">+ Add section</button>
          </div>
        )}
        </>
        )}
      </section>

    </div>
  )
}
