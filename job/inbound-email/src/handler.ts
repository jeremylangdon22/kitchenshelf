import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses'
import { getDb, generateExternalUid } from '@gourmise/db'
import type { ProcessResult } from './types'

const URL_REGEX = /https?:\/\/[^\s<>"{}|\\^`[\]]+/g

export interface ParsedEmail {
  senderAddress: string
  subject: string | null
  bodyText: string
}

export interface EmailDeps {
  sesClient: SESClient
  fromEmail: string
}

export async function processEmail(
  email: ParsedEmail,
  deps: EmailDeps,
): Promise<ProcessResult> {
  const sql = getDb()

  // Match sender to a chef by login email
  const chefs = await sql<Array<{ id: number }>>`
    SELECT id FROM chef
    WHERE email_address = ${email.senderAddress.toLowerCase()}
      AND is_deleted = FALSE
  `

  if (chefs.length === 0) {
    await sendBounce(email.senderAddress, email, deps)
    return { referencesCreated: 0, bounced: true }
  }

  const chefId = chefs[0].id
  const urls = extractUrls(email.bodyText)

  const saved: Array<{ url: string; title: string | null; externalUid: string }> = []
  for (const url of urls) {
    const title = await fetchPageTitle(url)
    const externalUid = generateExternalUid()
    await sql`
      INSERT INTO reference (external_uid, chef_id, url, title)
      VALUES (${externalUid}, ${chefId}, ${url}, ${title ?? null})
    `
    saved.push({ url, title, externalUid })
  }

  await sendConfirmation(email.senderAddress, saved, deps)
  return { referencesCreated: saved.length, bounced: false }
}

export function extractUrls(text: string): string[] {
  const matches = text.match(URL_REGEX) ?? []
  // Deduplicate and strip trailing punctuation that commonly attaches to URLs
  const cleaned = matches.map(u => u.replace(/[.,;:!?)]+$/, ''))
  return [...new Set(cleaned)]
}

export async function fetchPageTitle(url: string): Promise<string | null> {
  const slug = titleFromSlug(url)
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36' },
      signal: AbortSignal.timeout(8000),
    })
    const html = await res.text()
    // Prefer og:title (recipe sites always populate it with the real title)
    const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
              ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)
    if (og) return og[1].trim().replace(/\s+/g, ' ')
    const title = html.match(/<title[^>]*>([^<]+)<\/title>/i)
    if (title) {
      const t = title[1].trim().replace(/\s+/g, ' ')
      return isUselessTitle(t) ? (slug ?? 'Untitled Link') : t
    }
    return slug ?? 'Untitled Link'
  } catch {
    return slug ?? 'Untitled Link'
  }
}

function isUselessTitle(title: string): boolean {
  const lower = title.toLowerCase()
  return (
    lower === 'simple page' ||
    lower.startsWith('just a moment') ||
    lower === 'attention required!' ||
    lower === 'access denied' ||
    lower === 'please wait...' ||
    lower === '403 forbidden' ||
    lower === '404 not found'
  )
}

function titleFromSlug(url: string): string | null {
  try {
    const segments = new URL(url).pathname.split('/').filter(Boolean)
    if (segments.length === 0) return null
    const slug = segments[segments.length - 1].replace(/\.[^.]+$/, '')
    if (slug.length < 3) return null
    return slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
  } catch {
    return null
  }
}

async function sendConfirmation(
  toAddress: string,
  saved: Array<{ url: string; title: string | null; externalUid: string }>,
  deps: EmailDeps,
): Promise<void> {
  const lines: string[] = []

  if (saved.length === 0) {
    lines.push(
      "Hi,",
      "",
      "We received your email but couldn't find any URLs in it.",
      "",
      "Forward an email containing a recipe URL and we'll save it to your Gourmise reference inbox.",
      "",
      "— Gourmise",
    )
  } else {
    lines.push(
      "Hi,",
      "",
      saved.length === 1
        ? "We saved 1 recipe to your Gourmise reference inbox:"
        : `We saved ${saved.length} recipes to your Gourmise reference inbox:`,
      "",
      ...saved.map(({ url, title, externalUid }) =>
        `  • ${title ?? url}${title ? `\n    ${url}` : ''}\n    ref: ${externalUid}`
      ),
      "",
      "— Gourmise",
    )
  }

  await deps.sesClient.send(new SendEmailCommand({
    Source: `"Gourmise Network" <${deps.fromEmail}>`,
    Destination: { ToAddresses: [toAddress] },
    Message: {
      Subject: { Data: saved.length > 0 ? "Saved to your Gourmise inbox" : "We couldn't find a URL in your email" },
      Body: {
        Text: { Data: lines.join("\n") },
      },
    },
  }))
}

async function sendBounce(toAddress: string, email: ParsedEmail, deps: EmailDeps): Promise<void> {
  const lines = [
    "Hi,",
    "",
    "We received your email but couldn't match it to a Gourmise account.",
    "",
    "Make sure you're sending from the email address you signed up with.",
    "You can check your account email at app.gourmise.net/profile.",
    "",
    "— Gourmise",
  ]

  if (email.bodyText.trim()) {
    lines.push("", "---", "Your original message:", "", email.bodyText.trim())
  }

  await deps.sesClient.send(new SendEmailCommand({
    Source: `"Gourmise Network" <${deps.fromEmail}>`,
    Destination: { ToAddresses: [toAddress] },
    Message: {
      Subject: { Data: "We didn't recognize your email address" },
      Body: {
        Text: { Data: lines.join("\n") },
      },
    },
  }))
}
