// ---------------------------------------------------------------------------
// Shared types for Cortex input/output
// ---------------------------------------------------------------------------

export interface ParsedIngredient {
  name: string
  quantity?: number
  unit?: string
  note?: string
  groupName?: string
}

export interface ParsedStep {
  instructions: string
  note?: string
  groupName?: string
}

export interface ParsedRecipe {
  title?: string
  description?: string
  servingCount?: number
  ingredients: ParsedIngredient[]
  steps: ParsedStep[]
}

export interface ItemAssignment {
  itemId: number | null  // null = Cortex could not match
  name: string           // canonical item name
  needsReview: boolean
}

export interface CategorySuggestion {
  categoryGroupName: string  // e.g. "Cuisine", "Diet"
  categoryName: string       // e.g. "Italian", "Gluten-Free"
  confidence: number         // 0–1
}

export type DiffStatus = 'new' | 'conflict' | 'same'

export interface IngredientDiffItem {
  status: DiffStatus
  sourceIngredient: ParsedIngredient
  targetIngredient?: ParsedIngredient  // present when status = 'conflict' | 'same'
  conflictingFields?: Array<keyof ParsedIngredient>
}

export interface IngredientDiff {
  items: IngredientDiffItem[]
}

export interface StepDiffItem {
  status: DiffStatus
  sourceStep: ParsedStep
  targetStep?: ParsedStep
}

export interface StepDiff {
  items: StepDiffItem[]
}
