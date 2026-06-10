export function toRecipeSlug(title: string, uid: string): string {
  const prefix = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return prefix ? `${prefix}-${uid}` : uid
}

export function uidFromRecipeSlug(slug: string): string {
  return slug.slice(-8)
}
