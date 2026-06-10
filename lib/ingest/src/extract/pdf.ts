import { getResolvedPDFJS } from 'unpdf'
import { cleanLines, joinContinuations } from './utils'

// Items within this many PDF points in y are treated as being on the same line.
// 1.5pt is tight enough to separate adjacent visual lines (typical line spacing
// is 10-14pt) while tolerating sub-pixel baseline shifts within a single line.
const Y_LINE_THRESHOLD = 1.5
// Minimum x-gap between two detected columns; smaller gaps are not column splits.
const COLUMN_SPLIT_MIN_GAP = 15
// Both detected columns must contain at least this fraction of total page items.
const COLUMN_MIN_ITEM_FRACTION = 0.15
// Pages narrower than this x-range (in PDF points) cannot fit two columns.
// 80pt ≈ 1 inch — typical letter-width pages span 400-500pt.
const COLUMN_MIN_X_RANGE = 80

type PdfTextItem = { str: string; x: number; y: number; width: number }

// Detect if a page's items form a two-column layout. Scans x-start gaps that
// fall in the middle 30-70% of the content x-range, filters to those where
// both sides have ≥ COLUMN_MIN_ITEM_FRACTION of items, and returns the largest
// qualifying gap's midpoint. Returns null for single-column pages.
function detectColumnSplit(items: PdfTextItem[]): number | null {
  if (items.length < 8) return null
  const allX = items.map(i => i.x).sort((a, b) => a - b)
  const xMin = allX[0]
  const xMax = allX[allX.length - 1]
  const xRange = xMax - xMin
  if (xRange < COLUMN_MIN_X_RANGE) return null

  const uniqueXs = [...new Set(allX)].sort((a, b) => a - b)
  let bestGap = 0
  let bestSplitX: number | null = null

  for (let i = 1; i < uniqueXs.length; i++) {
    const gap = uniqueXs[i] - uniqueXs[i - 1]
    if (gap < COLUMN_SPLIT_MIN_GAP) continue
    const midX = (uniqueXs[i] + uniqueXs[i - 1]) / 2
    const rel = (midX - xMin) / xRange
    if (rel < 0.3 || rel > 0.7) continue

    const leftCount = items.filter(item => item.x < midX).length
    const rightCount = items.filter(item => item.x >= midX).length
    if (leftCount < items.length * COLUMN_MIN_ITEM_FRACTION) continue
    if (rightCount < items.length * COLUMN_MIN_ITEM_FRACTION) continue

    if (gap > bestGap) {
      bestGap = gap
      bestSplitX = midX
    }
  }

  return bestSplitX
}

// Assemble a set of items into text lines. When sortByY is true (default),
// items are sorted top-to-bottom (y desc) then left-to-right (x asc) within
// each y-band first — this restores visual order when the content stream is
// out of sequence. When sortByY is false, items are processed in the order
// they were provided (preserving stream order).
function assembleLines(items: PdfTextItem[], sortByY = true): string[] {
  const ordered = sortByY
    ? [...items].sort((a, b) => {
        const yDiff = b.y - a.y
        if (Math.abs(yDiff) > Y_LINE_THRESHOLD) return yDiff
        return a.x - b.x
      })
    : items
  const lines: string[] = []
  let line = ''
  let prevEndX = 0
  let prevY = NaN
  for (const { str, x, y, width } of ordered) {
    const isNewLine = !isNaN(prevY) && Math.abs(y - prevY) > Y_LINE_THRESHOLD
    if (isNewLine) {
      if (line.trim()) lines.push(line.trim())
      line = str
    } else if (line.length > 0) {
      const gap = x - prevEndX
      if (gap > 0 && !line.endsWith(' ') && str.length > 0 && !str.startsWith(' ')) {
        line += ' ' + str
      } else {
        line += str
      }
    } else {
      line = str
    }
    prevEndX = x + width
    prevY = y
  }
  if (line.trim()) lines.push(line.trim())
  return lines
}

// Extract text lines from a PDF using pdfjs TextContent positional data.
// Items are sorted by y-position (top-to-bottom) within each page before
// assembly — this restores visual reading order when the content stream emits
// sections out of sequence (e.g. a NOTES block before a step continuation).
// Two-column pages are detected and each column is assembled independently,
// preventing left/right column content from interleaving.
async function getPdfLines(data: Buffer): Promise<string[]> {
  const { getDocument } = await getResolvedPDFJS()
  const pdf = await getDocument({
    data: new Uint8Array(data),
    isEvalSupported: false,
    useSystemFonts: true,
  }).promise

  const allLines: string[] = []

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum)
    const content = await page.getTextContent()

    const pageItems: PdfTextItem[] = []
    for (const raw of content.items) {
      if (!('str' in raw)) continue
      const item = raw as { str: string; transform: number[]; width: number }
      if (item.str == null) continue
      pageItems.push({ str: item.str, x: item.transform[4], y: item.transform[5], width: item.width })
    }

    const isMultiColumn = detectColumnSplit(pageItems) !== null
    if (isMultiColumn) {
      // Two-column page: stream order is already correct — the content stream
      // naturally separates columns and places attribution/metadata in the right
      // positions. Y-sorting would interleave columns at the same y-level and
      // pull attribution/header content into the ingredient zone.
      allLines.push(...assembleLines(pageItems, false))
    } else {
      // Single-column page: y-sort to restore visual reading order when the
      // content stream emits sections out of sequence (e.g. a NOTES block
      // emitted before a step continuation that is visually above it).
      allLines.push(...assembleLines(pageItems, true))
    }
  }

  return mergeStandaloneStepNumbers(allLines)
}

// Merge bare step-number lines (e.g. "1", "2") with the adjacent prose line.
// WPRM print PDFs render each step number as a separate text item. In stream
// order the digit precedes the prose; after y-sorting the digit may follow
// the prose when the step number baseline sits a few points below the text
// baseline. Both orderings are handled here.
function mergeStandaloneStepNumbers(lines: string[]): string[] {
  const result: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const next = i + 1 < lines.length ? lines[i + 1] : ''
    if (/^\d{1,2}$/.test(line) && next.length >= 15 && /^[A-Z]/.test(next)) {
      // Normal order: digit before prose
      result.push(`${line}. ${next}`)
      i++
    } else if (/^\d{1,2}$/.test(next) && line.length >= 15 && /^[A-Z]/.test(line)) {
      // Reversed order: prose before digit (y-sort artifact when step number
      // baseline is slightly below text baseline in the PDF content stream)
      result.push(`${next}. ${line}`)
      i++
    } else {
      result.push(line)
    }
  }
  return result
}

// Collapse space-separated single-letter tokens in all-caps lines.
// Handles pdfjs rendering of bold headings where e.g. "INSTRUCTIONS" → "INS T R U C T IONS".
// Only compresses when every token is ALL-CAPS AND at least one token is short (1-3 chars) —
// the short-token guard is the actual signature of the pdfjs spacing bug. Without it,
// legitimate multi-word headings like "FOR THE GARLIC" would collapse to "FORTHEGARLIC"
// and break the "For the …" ingredient heading pattern.
function compressSpacedCaps(line: string): string {
  const trimmed = line.trim()
  const hasColon = /\s*:$/.test(trimmed)
  const body = trimmed.replace(/\s*:$/, '').trim()
  const words = body.split(/\s+/)
  if (
    words.length > 1 &&
    words.every(w => /^[A-Z]+$/.test(w)) &&
    words.some(w => w.length <= 3)
  ) {
    return words.join('') + (hasColon ? ':' : '')
  }
  return trimmed
}

// Returns true when the line is a multi-word ALL-CAPS heading — detects sub-section
// headers like "CABBAGE STEAKS:", "OPTIONAL TOPPINGS:", and their spaced-letter
// rendering variants like "T OPPINGS :", "NO T ES".
// Requires at least two tokens so single-word abbreviations ("MSG", "EVOO") are not
// mistakenly filtered from ingredient candidates.
function isAllCapsHeading(line: string): boolean {
  const body = line.trim().replace(/\s*:$/, '').trim()
  const words = body.split(/\s+/)
  if (words.length < 2) return false
  return words.every(w => /^[A-Z]+$/.test(w))
}

// Headings matched only when the trimmed line contains nothing else — prevents
// words like "method" inside a sentence from being treated as a section heading.
const ING_HEADING_LINE  = /^(?:For\s+the\s+\w.*|Ingredients?(?:\s+(?:for|list))?)\s*:?\s*$/i
const STEP_HEADING_LINE = /^(?:Directions?|Instructions?|Method|Steps?|Preparation|How\s+to\s+make)\s*:?\s*$/i
// Lines to discard: URLs, timestamps, page markers, nutrition facts, vote/rating lines
const CONTENT_NOISE = /^(https?:\/\/|www\.|[\d]{1,2}\/[\d]{1,2}\/[\d]{2,4}|\d+\/\d+$|Per\s+serving\b|.*\b(?:calories|saturated\s+fat|cholesterol|sodium|dietary\s+fiber|potassium)\b|\d+\s+from\s+\d+\s+votes?\b)/i

// Lines that begin with a quantity — strong signal that the line is an ingredient.
const ING_QUANTITY_PREFIX = /^(?:\d[\d/]*(?:\s+[\d/¼½¾⅓⅔⅛⅜⅝⅞]+)?\s|[¼½¾⅓⅔⅛⅜⅝⅞])/

// Split a concatenated ingredient blob (no ● or \n separators) into individual lines.
// Marks split points before unicode fractions and integer+unit patterns.
// Only the pre-comma portion is examined — everything after the first comma is a
// preparation note (e.g. "divided 2½ cups for crust") that may contain sub-measurements
// which must not be mistaken for new ingredient starts.
const UNIT_WORDS = 'cups?|tablespoons?|[Tt]bsp|teaspoons?|tsp|pounds?|lbs?|oz|ounces?|cans?|cloves?|pinch(?:es)?|dash(?:es)?|pieces?|whole|large|medium|small|inches?|fluid|fl\\.?\\s+oz|slices?|bunches?|sprigs?|handfuls?|wedges?|stalks?|heads?|knobs?|ears?|strips?|zest|juice|rind'
export function resplitConcatenatedIngredients(line: string): string[] {
  if (line.length < 30) return [line]
  const commaIdx = line.indexOf(',')
  const head = commaIdx !== -1 ? line.slice(0, commaIdx) : line
  const tail = commaIdx !== -1 ? line.slice(commaIdx) : ''
  const marked = head
    // split before a unicode fraction: ¼ cup … or ¾ tsp …
    // negative lookbehind on \d prevents splitting mixed numbers like "1 ½"
    .replace(/(?<!\d)\s+(?=[¼½¾⅓⅔⅛⅜⅝⅞](?:\s|$))/g, '\x00')
    // split before: integer (optional slash-fraction) + unit word, but NOT inside parens like (4 pound)
    .replace(new RegExp(`\\s+(?=\\d+(?:[/]\\d+)?\\s+(?!\\()(?:${UNIT_WORDS})\\b)`, 'gi'), '\x00')
  const parts = marked.split('\x00').map(s => s.trim()).filter(Boolean)
  if (parts.length > 1) {
    // Reattach the comma note to the last part — the comma in the original line
    // follows the last ingredient before the note, not the first.
    return [...parts.slice(0, -1), parts[parts.length - 1] + tail]
  }
  return [line]
}

// Detect a numbered-step sequence (1. 2. 3.) and return the line index of step 1.
// Handles per-line steps and inline-concatenated steps ("1. Do X. 2. Do Y.").
function findNumberedStepSequence(lines: string[]): number {
  for (let i = 0; i < lines.length; i++) {
    if (/^1[.)]\s/.test(lines[i].trim())) {
      // Confirm step 2 appears within the next ~25 lines (or inline on the same line)
      const window = lines.slice(i, Math.min(i + 25, lines.length)).join('\n')
      if (/\b2[.)]\s/.test(window)) return i
    }
  }
  return -1
}

// Clean and split raw lines into ingredient candidates, handling ● separators and concatenated blobs.
function extractIngredientCandidates(lines: string[]): string[] {
  return lines
    .map(s => s.trim())
    .filter(s => !isAllCapsHeading(s))
    .flatMap(s => s.split('●').map(p => p.trim()))
    .flatMap(resplitConcatenatedIngredients)
    .filter(s => s.length > 1 && !CONTENT_NOISE.test(s))
}

// Minimum line length to be considered step prose (not an ingredient continuation).
const SPILLOVER_PROSE_MIN_LENGTH = 80
// Maximum line length considered for section heading detection.
const SPILLOVER_HEADING_MAX_LENGTH = 40

// Collect ingredient lines that spill over into the post-step zone.
// Handles two-column PDFs (e.g. NYT) where the ingredient list continues on a
// later page after the steps section. Starts a cluster on the first
// quantity-prefixed line; collects subsequent non-prose, non-heading lines.
// Terminates and does NOT restart when step prose or a section heading is found —
// prevents unbounded scanning of the full document.
function collectIngredientSpillover(lines: string[]): string[] {
  const result: string[] = []
  let clusterActive = false
  for (const line of lines) {
    const trimmedLine = line.trim()
    if (!trimmedLine || CONTENT_NOISE.test(trimmedLine)) {
      if (clusterActive) break  // noise inside an active cluster signals end of spillover
      continue
    }
    if (ING_QUANTITY_PREFIX.test(trimmedLine)) {
      clusterActive = true
      result.push(trimmedLine)
    } else if (clusterActive) {
      // Long lines are step prose; short ALL-CAPS or known-noise headings mark end of recipe content.
      // Title-case alone is NOT used — it also matches ingredient continuation lines like "Heavy Cream".
      const isStepProse = trimmedLine.length > SPILLOVER_PROSE_MIN_LENGTH
      const isSectionHeading = trimmedLine.length < SPILLOVER_HEADING_MAX_LENGTH && (
        /^[A-Z][A-Z\s]+$/.test(trimmedLine) ||
        /^(?:Private\s+Notes?|Nutritional?\s+Info(?:rmation)?|Cook'?s?\s+Notes?|Yield|Serves?)\b/i.test(trimmedLine)
      )
      if (isStepProse || isSectionHeading) break
      result.push(trimmedLine)
    }
  }
  return result
}

// Parse step content from raw lines — handles numbered and prose formats.
// Numbered lines are treated as hard step boundaries regardless of terminal punctuation.
function parseSteps(lines: string[]): string[] {
  const rawLines = lines.flatMap(s => s.split(/\s+(?=\d{1,2}\.\s)/))
  const merged: string[] = []
  for (const line of rawLines) {
    const isNewStep = /^\d{1,2}[.)]\s/.test(line.trim())
    const stripped = line.replace(/^\d{1,2}[.)]\s*/, '').trim()
    if (stripped.length <= 1 || CONTENT_NOISE.test(stripped)) continue
    if (merged.length > 0 && !isNewStep && !/[.!?)\]"]$/.test(merged[merged.length - 1])) {
      merged[merged.length - 1] += ' ' + stripped
    } else {
      merged.push(stripped)
    }
  }
  return merged
}

// Lines with 2+ all-caps words (2+ chars each) are navigation menus, not recipe content.
function isNavNoise(s: string): boolean {
  return s.split(/\s+/).filter(w => /^[A-Z]{2,}$/.test(w)).length >= 2
}

// Parse steps from a confirmed numbered sequence. Two-pass approach:
// 1. Find all numbered step positions (1, 2, 3…) in the lines array.
// 2. For each step, collect lines from its position up to the next step's position,
//    with two stopping conditions to avoid sweeping in navigation/notes content:
//    a. Stop at terminal punctuation if what follows within the range is empty or nav noise.
//    b. Safety cap of MAX_LINES_PER_STEP lines — a backstop for the last step (which has
//       no range bound); intermediate steps are bounded by the next step's index regardless.
//       Set high enough to never truncate a real step — even verbose 6-sentence instructions
//       rarely exceed 10 PDF lines; 20 gives ample headroom.
const MAX_LINES_PER_STEP = 20
function parseNumberedSteps(lines: string[]): string[] {
  const stepIndices: number[] = []
  let expected = 1
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim()
    if (t && !CONTENT_NOISE.test(t) && new RegExp(`^${expected}[.)]\\s`).test(t)) {
      stepIndices.push(i)
      expected++
    }
  }
  if (stepIndices.length === 0) return []

  const relevant: string[] = []
  for (let s = 0; s < stepIndices.length; s++) {
    const rangeEnd = s + 1 < stepIndices.length ? stepIndices[s + 1] : lines.length
    let collected = 0
    for (let i = stepIndices[s]; i < rangeEnd; i++) {
      const stripped = lines[i].trim()
      if (!stripped || CONTENT_NOISE.test(stripped)) continue
      if (isAllCapsHeading(stripped)) {
        // Known recipe-end sections terminate step collection; other sub-headings are skipped.
        if (/^(?:Notes?|Nutrition(?:al)?(?:Information)?|PrivateNotes?)$/i.test(compressSpacedCaps(stripped))) break
        continue
      }
      relevant.push(stripped)
      collected++

      if (/[.!?)\]"]$/.test(stripped)) {
        // At terminal punctuation, look ahead for the next non-empty content
        // within this step's range. If there's nothing left or it's nav noise, stop.
        let nextContent = ''
        for (let j = i + 1; j < rangeEnd; j++) {
          const t = lines[j].trim()
          if (t && !CONTENT_NOISE.test(t)) { nextContent = t; break }
        }
        if (!nextContent || isNavNoise(nextContent)) break
      }

      if (collected >= MAX_LINES_PER_STEP) break
    }
  }

  return parseSteps(relevant)
}

export async function extractFromPdf(data: Buffer): Promise<{ ingredients: string[]; steps: string[] }> {
  try {
    const lines = await getPdfLines(data)

    // ── Strategy 1: numbered-step anchor ──────────────────────────────────────
    // Finding where numbered steps actually begin is a reliable structural signal.
    // Everything before step 1 is the ingredient zone. Use the LAST ingredient
    // heading to narrow the zone top — this skips TOC headings that appear before
    // the real content (e.g. WPRM print PDFs put Ingredients/Instructions as
    // adjacent TOC lines near the top, then the actual content further down).
    const stepStartIdx = findNumberedStepSequence(lines)
    if (stepStartIdx > 0) {
      const preStepLines = lines.slice(0, stepStartIdx)

      // Find the LAST ingredient heading in the pre-step zone
      let lastIngHeadingIdx = -1
      for (let i = preStepLines.length - 1; i >= 0; i--) {
        if (ING_HEADING_LINE.test(compressSpacedCaps(preStepLines[i].trim()))) {
          lastIngHeadingIdx = i
          break
        }
      }

      // Use heading-bounded zone when heading is meaningfully close to the steps
      // (distance > 3 rules out adjacent TOC pairs); otherwise use full pre-step zone.
      const ingZoneLines = lastIngHeadingIdx !== -1 && (stepStartIdx - lastIngHeadingIdx) > 3
        ? preStepLines.slice(lastIngHeadingIdx + 1)
        : preStepLines

      const allCleaned   = extractIngredientCandidates(ingZoneLines)
      const quantityOnly = allCleaned.filter(s => ING_QUANTITY_PREFIX.test(s))
      // Prefer quantity-prefixed lines (more precise); fall back to all cleaned lines
      // when zone was tightly bounded by a heading (heading context = sufficient trust).
      const ingredients = quantityOnly.length >= 2 ? quantityOnly
        : lastIngHeadingIdx !== -1 && allCleaned.length >= 2 ? allCleaned
        : quantityOnly

      const steps = parseNumberedSteps(lines.slice(stepStartIdx))

      if (ingredients.length >= 2) {
        return { ingredients: joinContinuations(cleanLines(ingredients)), steps: cleanLines(steps) }
      }
    }

    // ── Strategy 2: heading-bounded, skipping TOC-adjacent pairs ─────────────
    // Handles PDFs with clear section headings but no numbered steps. Skips
    // heading pairs where the step heading immediately follows the ingredient
    // heading (within 3 lines) — those are TOC entries, not real section breaks.
    {
      const ingIndices  = lines.flatMap((l, i) => ING_HEADING_LINE.test(compressSpacedCaps(l.trim()))  ? [i] : [])
      const stepIndices = lines.flatMap((l, i) => STEP_HEADING_LINE.test(compressSpacedCaps(l.trim())) ? [i] : [])

      for (const ingIdx of ingIndices) {
        // Skip if the immediately-following step heading is adjacent (= TOC pair)
        const adjacentStep = stepIndices.find(s => s > ingIdx && s <= ingIdx + 3)
        if (adjacentStep !== undefined) continue

        const stepIdx = stepIndices.find(s => s > ingIdx) ?? -1
        const rawIngLines = stepIdx !== -1
          ? lines.slice(ingIdx + 1, stepIdx)
          : lines.slice(ingIdx + 1)
        const ingredients = extractIngredientCandidates(rawIngLines)
        if (ingredients.length >= 2) {
          const postStepLines = stepIdx !== -1 ? lines.slice(stepIdx + 1) : []
          const steps = postStepLines.length > 0 ? parseSteps(postStepLines) : []
          // Collect any ingredient lines that spill into the post-step zone
          // (two-column PDFs can have ingredient continuation on a later page)
          const spillover = postStepLines.length > 0
            ? extractIngredientCandidates(collectIngredientSpillover(postStepLines))
            : []
          const allIngredients = spillover.length > 0 ? [...ingredients, ...spillover] : ingredients
          return { ingredients: joinContinuations(cleanLines(allIngredients)), steps: cleanLines(steps) }
        }
      }
    }

    // ── Strategy 3: quantity-prefix pattern only ──────────────────────────────
    // No structural anchors — collect lines that start with a number or fraction.
    // Pre-filter by quantity prefix before splitting: concatenated ingredient blobs
    // always start with a quantity, and splitting prose lines can produce false positives
    // (e.g. "end up with 6 or 7 slices/steaks." → "7 slices/steaks." via unit-word split).
    {
      const candidates = lines
        .map(s => s.trim())
        .filter(s => ING_QUANTITY_PREFIX.test(s))
        .flatMap(resplitConcatenatedIngredients)
        .filter(s => ING_QUANTITY_PREFIX.test(s) && !CONTENT_NOISE.test(s))
      if (candidates.length >= 2) {
        return { ingredients: joinContinuations(cleanLines(candidates)), steps: [] }
      }
    }

    // ── Strategy 4: fallback ──────────────────────────────────────────────────
    const fallbackLines = lines
      .flatMap(s => s.split('●'))
      .map(s => s.trim())
      .flatMap(resplitConcatenatedIngredients)
      .filter(s => s.length > 0 && !CONTENT_NOISE.test(s))
    return { ingredients: joinContinuations(cleanLines(fallbackLines)), steps: [] }
  } catch {
    return { ingredients: [], steps: [] }
  }
}

const JPEG_SOI = Buffer.from([0xff, 0xd8, 0xff])
const JPEG_EOI = Buffer.from([0xff, 0xd9])
const MIN_IMAGE_BYTES = 30_000

// Extract embedded JPEG images from a PDF buffer by scanning for JPEG SOI/EOI markers.
// Returns one Buffer per image found that is at least MIN_IMAGE_BYTES (filters thumbnails).
export function extractImagesFromPdf(data: Buffer): Buffer[] {
  const images: Buffer[] = []
  let pos = 0
  while (pos < data.length) {
    const start = data.indexOf(JPEG_SOI, pos)
    if (start === -1) break
    const end = data.indexOf(JPEG_EOI, start + 3)
    if (end === -1) { pos = start + 3; continue }
    const jpeg = data.subarray(start, end + 2)
    if (jpeg.length >= MIN_IMAGE_BYTES) images.push(jpeg)
    pos = end + 2
  }
  return images
}
