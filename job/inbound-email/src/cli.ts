/**
 * Local test CLI for the inbound email handler.
 * Bypasses SES/SNS/S3 and calls processEmail directly.
 *
 * Usage:
 *   DATABASE_URL=... ts-node src/cli.ts --from chef@example.com --body "https://..."
 *   DATABASE_URL=... ts-node src/cli.ts --from chef@example.com --url "https://..."
 */

import 'dotenv/config'
import { SESClient } from '@aws-sdk/client-ses'
import { processEmail } from './handler'

function arg(name: string): string | undefined {
  const idx = process.argv.indexOf(`--${name}`)
  return idx !== -1 ? process.argv[idx + 1] : undefined
}

async function main() {
  const from = arg('from')
  const body = arg('body') ?? arg('url')

  if (!from || !body) {
    console.error('Usage: ts-node src/cli.ts --from <email> --body "<text or URL>"')
    process.exit(1)
  }

  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL must be set')
    process.exit(1)
  }

  console.log(`Sender:  ${from}`)
  console.log(`Body:    ${body}`)
  console.log()

  const result = await processEmail(
    { senderAddress: from, subject: 'CLI test', bodyText: body },
    {
      sesClient: new SESClient({ region: 'us-west-2' }),
      fromEmail: process.env.FROM_EMAIL ?? 'save@recipes.gourmise.net',
    },
  )

  if (result.bounced) {
    console.log('Result: bounced (sender not found)')
  } else {
    console.log(`Result: ${result.referencesCreated} reference(s) created`)
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
