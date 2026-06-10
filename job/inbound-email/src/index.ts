import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3'
import { SESClient } from '@aws-sdk/client-ses'
import { SSMClient, GetParameterCommand } from '@aws-sdk/client-ssm'
import { simpleParser } from 'mailparser'
import type { SnsEvent, SesNotification } from './types'
import { processEmail } from './handler'

const region = process.env.AWS_REGION ?? 'us-east-1'
const s3  = new S3Client({ region })
const ses = new SESClient({ region })
const ssm = new SSMClient({ region })
const FROM_EMAIL = process.env.FROM_EMAIL ?? 'add@gourmise.net'

// Resolved once at cold start and reused across warm invocations
let databaseUrl: string | null = null

async function getDbUrl(): Promise<string> {
  if (databaseUrl) return databaseUrl
  const ssmPath = process.env.DATABASE_URL_SSM_PATH
  if (!ssmPath) throw new Error('DATABASE_URL_SSM_PATH not set')
  const result = await ssm.send(new GetParameterCommand({ Name: ssmPath, WithDecryption: true }))
  databaseUrl = result.Parameter?.Value ?? null
  if (!databaseUrl) throw new Error(`SSM parameter ${ssmPath} is empty`)
  process.env.DATABASE_URL = databaseUrl  // @gourmise/db reads from DATABASE_URL
  return databaseUrl
}

export async function handler(event: SnsEvent): Promise<void> {
  await getDbUrl()

  for (const record of event.Records) {
    const notification: SesNotification = JSON.parse(record.Sns.Message)

    if (notification.notificationType !== 'Received') continue

    const { bucketName, objectKey } = notification.receipt.action

    // Fetch raw email from S3
    const s3Response = await s3.send(new GetObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
    }))

    const rawEmail = await s3Response.Body!.transformToString()

    // Parse MIME
    const parsed = await simpleParser(rawEmail)

    const senderAddress = (
      parsed.from?.value?.[0]?.address ??
      notification.mail.source
    ).toLowerCase()

    const bodyText = parsed.text ?? (parsed.html ? parsed.html.replace(/<[^>]+>/g, ' ') : '') ?? ''

    await processEmail(
      { senderAddress, subject: parsed.subject ?? null, bodyText },
      { sesClient: ses, fromEmail: FROM_EMAIL },
    )
  }
}
