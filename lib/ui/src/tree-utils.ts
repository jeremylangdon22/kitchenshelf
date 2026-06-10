export type Item = {
  id: number
  catalog_id: number
  catalog_name: string
  catalog_parent_name: string
  name: string
  is_seeded: boolean
  chef_id: number | null
  chef_external_uid: string | null
  created_at: string
  kind: string
  is_suppressed: boolean | null
  is_chef_owned: boolean
  is_staple: boolean | null
  low_level: string | null
  ingredient_singular_name: string | null
}

// TreeNode represents the catalog hierarchy: category → subcategory → items
// category nodes have children (subcategories); subcategory nodes have children (items); items are leaves
export type TreeNode = {
  id: number          // catalog.id for category/subcategory nodes; item.id for leaves
  name: string
  kind: string
  children: TreeNode[]
  item?: Item         // only set on leaf nodes
}

export const KIND_ORDER: Record<string, number> = { food: 0, supply: 1, household: 2 }

export function buildTree(items: Item[]): TreeNode[] {
  // Build category → subcategory → item tree from flat item list with catalog fields
  const categories = new Map<string, TreeNode>()
  const subcategories = new Map<string, TreeNode>()

  for (const item of items) {
    const catKey = item.catalog_parent_name
    const subKey = `${item.catalog_parent_name}/${item.catalog_name}`

    if (!categories.has(catKey)) {
      categories.set(catKey, { id: item.catalog_id, name: catKey, kind: item.kind, children: [] })
    }
    if (!subcategories.has(subKey)) {
      const sub: TreeNode = { id: item.catalog_id, name: item.catalog_name, kind: item.kind, children: [] }
      subcategories.set(subKey, sub)
      categories.get(catKey)!.children.push(sub)
    }

    const leaf: TreeNode = { id: item.id, name: item.name, kind: item.kind, children: [], item }
    subcategories.get(subKey)!.children.push(leaf)
  }

  const roots = [...categories.values()]
  roots.sort((a, b) => {
    const kindDiff = (KIND_ORDER[a.kind] ?? 3) - (KIND_ORDER[b.kind] ?? 3)
    if (kindDiff !== 0) return kindDiff
    return a.name.localeCompare(b.name)
  })
  for (const cat of roots) {
    cat.children.sort((a, b) => a.name.localeCompare(b.name))
    for (const sub of cat.children) sub.children.sort((a, b) => a.name.localeCompare(b.name))
  }
  return roots
}

// Minimal interface accepted by buildCatalogSubcategories — compatible with both
// the full Item type above and the nullable ItemFlat used in the ingredient editor.
export type CatalogItemLike = {
  catalog_id: number | null
  catalog_name: string | null
  catalog_parent_name: string | null
}

export type CatalogSub = { id: number; name: string; parent: string }

// Builds a flat, sorted list of subcategories from a list of items.
// Used to populate category <select> dropdowns in quick-create forms.
export function buildCatalogSubcategories(items: CatalogItemLike[]): CatalogSub[] {
  const cats = new Map<string, CatalogSub[]>()
  const seen = new Set<number>()
  for (const item of items) {
    if (!item.catalog_parent_name || !item.catalog_name || !item.catalog_id) continue
    if (!cats.has(item.catalog_parent_name)) cats.set(item.catalog_parent_name, [])
    if (!seen.has(item.catalog_id)) {
      seen.add(item.catalog_id)
      cats.get(item.catalog_parent_name)!.push({ id: item.catalog_id, name: item.catalog_name, parent: item.catalog_parent_name })
    }
  }
  return [...cats.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([, subs]) => subs.sort((a, b) => a.name.localeCompare(b.name)))
}

export function filterTree(nodes: TreeNode[], search: string): TreeNode[] {
  if (!search) return nodes
  const q = search.toLowerCase()
  return nodes.flatMap(node => {
    const matchedChildren = node.children.flatMap(sub => {
      const matchedLeaves = sub.children.filter(leaf => leaf.name.toLowerCase().includes(q))
      if (sub.name.toLowerCase().includes(q)) return [{ ...sub, children: sub.children }]
      if (matchedLeaves.length) return [{ ...sub, children: matchedLeaves }]
      return []
    })
    if (matchedChildren.length) return [{ ...node, children: matchedChildren }]
    return []
  })
}

// All items are leaves; this is kept for call-site compatibility
export function filterToLeaves(nodes: TreeNode[]): TreeNode[] {
  return nodes.flatMap(node => {
    const filteredChildren = node.children.flatMap(sub => {
      const leaves = sub.children.filter(leaf => leaf.children.length === 0)
      return leaves.length ? [{ ...sub, children: leaves }] : []
    })
    return filteredChildren.length ? [{ ...node, children: filteredChildren }] : []
  })
}

export function filterTreeByPredicate(nodes: TreeNode[], predicate: (item: Item) => boolean): TreeNode[] {
  return nodes.flatMap(node => {
    const filteredChildren = node.children.flatMap(sub => {
      const matchedLeaves = sub.children.filter(leaf => leaf.item && predicate(leaf.item))
      return matchedLeaves.length ? [{ ...sub, children: matchedLeaves }] : []
    })
    return filteredChildren.length ? [{ ...node, children: filteredChildren }] : []
  })
}
