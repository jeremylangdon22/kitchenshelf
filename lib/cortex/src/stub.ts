import type { CortexClient } from './interface'
import type {
  ParsedRecipe,
  ItemAssignment,
  CategorySuggestion,
  ParsedIngredient,
  ParsedStep,
  IngredientDiff,
  StepDiff,
} from './types'

/**
 * StubCortexClient — used in unit, integration, and E2E tests.
 * Returns minimal valid responses. Override individual methods in tests
 * that need specific Cortex behavior.
 */
export class StubCortexClient implements CortexClient {
  async parseRecipe(_content: string): Promise<ParsedRecipe> {
    return { ingredients: [], steps: [] }
  }

  async assignItem(ingredient: string): Promise<ItemAssignment> {
    return { itemId: null, name: ingredient, needsReview: true }
  }

  async inferCategories(_recipe: ParsedRecipe): Promise<CategorySuggestion[]> {
    return []
  }

  async diffIngredients(
    source: ParsedIngredient[],
    _target: ParsedIngredient[]
  ): Promise<IngredientDiff> {
    return { items: source.map(i => ({ status: 'new', sourceIngredient: i })) }
  }

  async diffSteps(source: ParsedStep[], _target: ParsedStep[]): Promise<StepDiff> {
    return { items: source.map(s => ({ status: 'new', sourceStep: s })) }
  }

  async ocr(_assetPath: string): Promise<string> {
    return ''
  }
}
