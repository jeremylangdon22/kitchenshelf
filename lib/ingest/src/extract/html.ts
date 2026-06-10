import { cleanLines, joinContinuations } from './utils'

function findRecipeSchema(data: unknown): Record<string, unknown> | null {
  if (!data || typeof data !== 'object') return null
  if (Array.isArray(data)) {
    for (const item of data) {
      const found = findRecipeSchema(item)
      if (found) return found
    }
    return null
  }
  const obj = data as Record<string, unknown>
  const type = obj['@type']
  const isRecipe = type === 'Recipe' || (Array.isArray(type) && type.includes('Recipe'))
  if (isRecipe) {
    const hasIngredients = Array.isArray(obj.recipeIngredient) && obj.recipeIngredient.length > 0
    const hasInstructions = Array.isArray(obj.recipeInstructions) && obj.recipeInstructions.length > 0
    if (hasIngredients || hasInstructions) return obj
  }
  // Recurse into all object values — handles @graph, ItemList, etc.
  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      const found = findRecipeSchema(val)
      if (found) return found
    }
  }
  return null
}

export function extractFromHtml(html: string): { ingredients: string[]; steps: string[] } {
  // JSON-LD schema.org/Recipe — most major recipe sites publish this
  for (const match of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const recipe = findRecipeSchema(JSON.parse(match[1]))
      if (!recipe) continue

      const ingredients: string[] = Array.isArray(recipe.recipeIngredient)
        ? joinContinuations(cleanLines(recipe.recipeIngredient.filter((s): s is string => typeof s === 'string')))
        : []

      const steps: string[] = []
      if (Array.isArray(recipe.recipeInstructions)) {
        for (const step of recipe.recipeInstructions) {
          if (typeof step === 'string') steps.push(step)
          else if (step && typeof step === 'object' && 'text' in step && typeof (step as Record<string, unknown>).text === 'string')
            steps.push((step as Record<string, unknown>).text as string)
        }
      }

      if (ingredients.length > 0 || steps.length > 0)
        return { ingredients, steps: joinContinuations(cleanLines(steps)) }
    } catch {}
  }

  // Fallback: <li> text content — can't distinguish ingredients from steps
  const raw = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
    .map(m => m[1].replace(/<[^>]+>/g, '').trim())
    .filter(s => s.length > 2 && s.length < 500)
  return { ingredients: joinContinuations(cleanLines(raw)), steps: [] }
}
