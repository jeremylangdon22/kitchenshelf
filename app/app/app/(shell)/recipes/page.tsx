'use client'

import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { trpc } from '../../../lib/trpc'
import { toRecipeSlug } from '../../../lib/recipe-slug'

export default function RecipesPage() {
  const router = useRouter()

  const { data: recipes, isLoading, error } = trpc.recipe.list.useQuery()
  const { data: groceryRecipeUids } = trpc.grocery.listRecipeUids.useQuery()
  const groceryUidSet = new Set(groceryRecipeUids ?? [])
  const create = trpc.recipe.create.useMutation({
    onSuccess: ({ externalUid }) => {
      router.push(`/recipes/${externalUid}?mode=edit&new=1`)
    },
  })

  function handleCreate() {
    create.mutate({ title: '' })
  }

  return (
    <div className="p-8 max-w-3xl">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-xl font-semibold text-ink">My Recipes</h1>
        <button
          onClick={handleCreate}
          disabled={create.isPending}
          className="rounded-lg bg-surface-inverse px-4 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          {create.isPending ? 'Creating…' : '+ New recipe'}
        </button>
      </div>

      {create.error && <p className="mb-4 text-sm text-danger-ink">{create.error.message}</p>}

      {isLoading ? (
        <p className="text-ink-subtle text-sm">Loading…</p>
      ) : error ? (
        <p className="text-sm text-ink-muted">Service temporarily unavailable. Please try again shortly.</p>
      ) : !recipes?.length ? (
        <div className="text-center py-20">
          <p className="text-ink-subtle text-sm mb-4">Your recipe collection is empty.</p>
          <button
            onClick={handleCreate}
            disabled={create.isPending}
            className="rounded-lg bg-surface-inverse px-5 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            Create your first recipe
          </button>
        </div>
      ) : (
        <div className="divide-y divide-line-subtle">
          {recipes.map(recipe => (
            <Link
              key={recipe.external_uid}
              href={`/recipes/${toRecipeSlug(recipe.title, recipe.external_uid)}`}
              className="flex items-center justify-between py-4 hover:bg-surface-subtle -mx-3 px-3 rounded-lg transition-colors"
            >
              <div className="flex items-center gap-4 min-w-0">
                {recipe.primary_photo_url ? (
                  <img
                    src={recipe.primary_photo_url}
                    alt=""
                    className="h-12 w-12 object-cover rounded shrink-0"
                  />
                ) : (
                  <div className="h-12 w-12 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{recipe.title || 'Untitled Recipe'}</p>
                  <p className="text-xs text-ink-subtle mt-0.5">
                    {new Date(recipe.updated_at).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {groceryUidSet.has(recipe.external_uid) && (
                  <span className="text-xs text-success" title="On grocery list">✓</span>
                )}
                {recipe.status === 'draft' && (
                  <span className="text-xs text-ink-subtle">Draft</span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
