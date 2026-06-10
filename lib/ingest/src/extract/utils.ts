export function cleanLines(lines: string[]): string[] {
  return lines.flatMap(line =>
    line
      .split(/(?:&nbsp;|&#160;| )+/)
      .map(s => s.trim())
      .filter(Boolean)
  )
}

// Matches lines that are bare measurements with no food name, e.g. "1/4 c. (30 g.)".
// Pattern: starts with a digit/fraction, optional unit word (≤8 chars), one or more
// parenthetical groups, and nothing else. Does NOT match "1 egg" (no paren) or
// "1 cup chicken broth (or veg broth)" (food words before the paren).
const MEASUREMENT_ONLY_LINE = /^[\d¼½¾⅓⅔⅛⅜⅝⅞][\d\s/.]*(?:[a-zA-Z.]{1,8}\s*)?(?:\([^)]*\)\s*)+$/

// Joins lines that are continuations of the previous line. Eight signals:
// 1. Previous line has an unclosed '(' (the next line closes it).
// 2. Current line starts with '(' (a parenthetical remark on its own line).
// 3. Previous line is a bare measurement (e.g. "1/4 c. (30 g.)") with no food name —
//    the ingredient name follows on the next line. Only joined when the current line
//    doesn't itself start with a digit (which would indicate a new ingredient).
// 4. Previous line ends with a dangling connector (and / or / plus) — PDF line-wrap
//    cut mid-phrase, e.g. "1 cup parsley, plus" / "more for serving". Only joined when
//    the current line doesn't start with a quantity (which would indicate a new ingredient).
// 5. Previous line starts with a quantity AND ends with a plain letter AND current line
//    starts lowercase with no quantity — word-wrap mid-food-name on a quantity-bearing line,
//    e.g. "2 (15 oz) cans cannellini" / "beans, rinsed". Requires a leading quantity on prev
//    to avoid merging adjacent quantity-less items (e.g. "kosher salt" / "black pepper").
// 6. Previous line ends with a digit/fraction immediately before "to" AND current line
//    starts with a quantity — "to" range split, e.g. "1½ to" / "2 pounds chicken thighs".
//    Requires the digit/fraction guard to block instructional fragments like "add to".
// 7. Previous line starts with a quantity AND ends with a dash/en-dash/em-dash AND current
//    line starts with a quantity — dash range split, e.g. "1½–" / "2 pounds chicken thighs".
// 8. Previous line ends with a hyphenated compound word AND current line starts lowercase
//    with no quantity — compound modifier wraps onto next line, e.g. "Homemade or
//    store-bought" / "croutons, for topping". Hyphen-termination rules out plain adjacent
//    items like "kosher salt", but a line ending in a trailing modifier ("extra-virgin")
//    followed by a lowercase-starting ingredient ("kosher salt") would still join — a known
//    edge case that's rare in practice since PDFs rarely break at a trailing hyphenated word.
export function joinContinuations(lines: string[]): string[] {
  const result: string[] = []
  for (const line of lines) {
    const prev = result.length > 0 ? result[result.length - 1] : null
    const currStartsWithMeasurement = /^[\d¼½¾⅓⅔⅛⅜⅝⅞]/.test(line)
    const prevHasUnclosedParen  = prev !== null && (prev.match(/\(/g) ?? []).length > (prev.match(/\)/g) ?? []).length
    const prevIsMeasurementOnly = prev !== null && MEASUREMENT_ONLY_LINE.test(prev)
    const prevEndsDangling      = prev !== null && /\b(?:and|or|plus)\s*$/.test(prev)
    const prevStartsWithQty     = prev !== null && /^[\d¼½¾⅓⅔⅛⅜⅝⅞]/.test(prev)
    const prevEndsWithWord      = prev !== null && /[a-zA-Z]$/.test(prev)
    const prevEndsRangeTo       = prev !== null && /(?:\d|[¼½¾⅓⅔⅛⅜⅝⅞])\s+to\s*$/.test(prev)
    const prevEndsRangeDash     = prev !== null && prevStartsWithQty && /[-–—]\s*$/.test(prev)
    const prevEndsHyphenWord    = prev !== null && /[a-zA-Z]-[a-zA-Z]+$/.test(prev)
    const currStartsLower       = /^[a-z]/.test(line) && !currStartsWithMeasurement
    if (prev !== null && (
      prevHasUnclosedParen ||
      line.startsWith('(') ||
      (prevIsMeasurementOnly && !currStartsWithMeasurement) ||
      (prevEndsDangling      && !currStartsWithMeasurement) ||
      (prevStartsWithQty     && prevEndsWithWord && currStartsLower) ||
      (prevEndsRangeTo       && currStartsWithMeasurement) ||
      (prevEndsRangeDash     && currStartsWithMeasurement) ||
      (prevEndsHyphenWord    && currStartsLower)
    )) {
      result[result.length - 1] = prev + ' ' + line
    } else {
      result.push(line)
    }
  }
  return result
}
