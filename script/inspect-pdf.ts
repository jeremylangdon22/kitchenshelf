#!/usr/bin/env node
// Dumps raw per-page text from a PDF so you can inspect what unpdf extracts
// before any cleanup logic runs.
//
// Usage: npx tsx script/inspect-pdf.ts path/to/recipe.pdf

import { readFile } from 'node:fs/promises'
import { extractText } from 'unpdf'

async function main() {
const [,, filePath] = process.argv
if (!filePath) {
  console.error('Usage: npx tsx script/inspect-pdf.ts <path-to-pdf>')
  process.exit(1)
}

const buffer = await readFile(filePath)
const { totalPages, text } = await extractText(new Uint8Array(buffer), { mergePages: false })

console.log(`Total pages: ${totalPages}\n`)

for (let i = 0; i < (text as string[]).length; i++) {
  console.log(`${'─'.repeat(60)}`)
  console.log(`PAGE ${i + 1}`)
  console.log(`${'─'.repeat(60)}`)
  console.log(JSON.stringify((text as string[])[i]))
  console.log()
  console.log((text as string[])[i])
  console.log()
}
}

main()
