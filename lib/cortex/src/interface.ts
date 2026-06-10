import type {
  ParsedRecipe,
  ItemAssignment,
  CategorySuggestion,
  ParsedIngredient,
  ParsedStep,
  IngredientDiff,
  StepDiff,
} from './types'

export interface CortexClient {
  parseRecipe(content: string): Promise<ParsedRecipe>
  assignItem(ingredient: string): Promise<ItemAssignment>
  inferCategories(recipe: ParsedRecipe): Promise<CategorySuggestion[]>
  diffIngredients(source: ParsedIngredient[], target: ParsedIngredient[]): Promise<IngredientDiff>
  diffSteps(source: ParsedStep[], target: ParsedStep[]): Promise<StepDiff>
  ocr(assetPath: string): Promise<string>
}
