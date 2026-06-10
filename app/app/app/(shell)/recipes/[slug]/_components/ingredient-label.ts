// Returns the canonical bold form matching the plurality of the matched text.
// Uses singularTarget when it is defined, differs from boldTarget, and the
// matched text is the singular form — otherwise returns boldTarget (plural).
export function pickBoldForm(matched: string, boldTarget: string, singularTarget: string | null | undefined): string {
  if (singularTarget && singularTarget !== boldTarget && matched.toLowerCase() === singularTarget.toLowerCase()) {
    return singularTarget
  }
  return boldTarget
}

// Returns variantText split into parts where odd-indexed parts should be bolded.
// Returns a single-element array if no match is found.
export function splitIngredientLabel(variantText: string, boldTarget: string): string[] {
  const words = boldTarget.trim().split(/\s+/)
  const pattern = words
    .map((w, i) => {
      const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      if (i < words.length - 1) return esc
      return esc.endsWith('s') ? `${esc.slice(0, -1)}s?` : `${esc}(?:e?s)?`
    })
    .join('[\\s-]+')
  return variantText.split(new RegExp(`(${pattern})`, 'i'))
}
