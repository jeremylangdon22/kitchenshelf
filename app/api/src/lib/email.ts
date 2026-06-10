import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses'

const ses = new SESClient({ region: process.env.AWS_REGION ?? 'us-west-2' })

export async function sendInviteEmail(firstName: string, emailAddress: string): Promise<void> {
  const fromEmail = process.env.FROM_EMAIL
  if (!fromEmail) throw new Error('FROM_EMAIL not configured')

  const appUrl = (process.env.NODE_ENV as string) === 'prod'
    ? 'https://app.gourmise.net'
    : 'https://app-staging.gourmise.net'

  const lines = [
    `Hi ${firstName},`,
    '',
    "You've been approved for Gourmise! Sign in with your Google account at:",
    '',
    `  ${appUrl}`,
    '',
    '— Gourmise',
  ]

  await ses.send(new SendEmailCommand({
    Source: `"Gourmise" <${fromEmail}>`,
    Destination: { ToAddresses: [emailAddress] },
    Message: {
      Subject: { Data: "You're invited to Gourmise" },
      Body: { Text: { Data: lines.join('\n') } },
    },
  }))
}
