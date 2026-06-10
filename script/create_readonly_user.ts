/**
 * create_readonly_user.ts
 *
 * Creates a read-only Postgres user for use by the db-query MCP server.
 * The user (snowflake_readonly) gets SELECT on all tables in the core and
 * public schemas, plus default privileges so future tables are covered.
 *
 * Usage:
 *   pnpm --filter @gourmise/scripts create-readonly-user --env local
 *   pnpm --filter @gourmise/scripts create-readonly-user --env staging --superuser-url <url>
 *   pnpm --filter @gourmise/scripts create-readonly-user --env prod    --superuser-url <url>
 *   pnpm --filter @gourmise/scripts create-readonly-user --env staging --superuser-url <url> --password <pw>
 *
 * For local: reads DATABASE_URL from .env.local (the local postgres superuser has CREATEROLE)
 * For staging/prod: the app DATABASE_URL lacks CREATEROLE; pass --superuser-url with admin credentials
 *
 * After running, store the generated readonly_database_url in SSM:
 *   /gourmise/{env}/readonly_database_url
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { SSMClient, GetParameterCommand } from '@aws-sdk/client-ssm'
import postgres from 'postgres'

const AWS_REGION = 'us-west-2'

function parseEnv(arg: string | undefined): 'local' | 'staging' | 'prod' {
  if (arg === 'local' || arg === 'staging' || arg === 'prod') return arg
  console.error('Usage: create-readonly-user --env local|staging|prod [--superuser-url <url>]')
  process.exit(1)
}

async function getAppConnectionString(env: 'local' | 'staging' | 'prod'): Promise<string> {
  if (env === 'local') {
    const repoRoot = join(__dirname, '..')
    const envFile = readFileSync(join(repoRoot, '.env.local'), 'utf8')
    const match = envFile.match(/^DATABASE_URL=(.+)$/m)
    if (!match) throw new Error('DATABASE_URL not found in .env.local')
    return match[1].trim()
  }
  const ssm = new SSMClient({ region: AWS_REGION })
  const res = await ssm.send(new GetParameterCommand({
    Name: `/gourmise/${env}/database_url`,
    WithDecryption: true,
  }))
  const url = res.Parameter?.Value
  if (!url) throw new Error(`DATABASE_URL not found in SSM for env=${env}`)
  return url
}

async function main() {
  const envIdx = process.argv.indexOf('--env')
  const env = parseEnv(process.argv[envIdx + 1])

  const superuserIdx = process.argv.indexOf('--superuser-url')
  const superuserUrl = superuserIdx !== -1 ? process.argv[superuserIdx + 1] : undefined

  if (env !== 'local' && !superuserUrl) {
    console.error('Error: --superuser-url is required for staging and prod (app user lacks CREATEROLE)')
    process.exit(1)
  }

  console.log(`Connecting to ${env} database…`)
  const appConnectionString = await getAppConnectionString(env)
  const adminConnectionString = superuserUrl ?? appConnectionString

  const isLocal = adminConnectionString.includes('localhost') || adminConnectionString.includes('127.0.0.1')
  const sql = postgres(adminConnectionString, { ssl: isLocal ? false : 'require', max: 1 })

  const passwordIdx = process.argv.indexOf('--password')
  const password = passwordIdx !== -1 ? process.argv[passwordIdx + 1] : randomBytes(24).toString('base64url')
  const readonlyUrl = appConnectionString.replace(
    /^(postgresql?:\/\/)[^:]+:[^@]+@/,
    `$1snowflake_readonly:${password}@`,
  )

  try {
    // Create role if it doesn't exist, or rotate its password
    await sql.unsafe(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'snowflake_readonly') THEN
          CREATE ROLE snowflake_readonly LOGIN PASSWORD '${password}';
        ELSE
          ALTER ROLE snowflake_readonly WITH PASSWORD '${password}';
        END IF;
      END
      $$
    `)

    // Grant schema access and SELECT on existing tables
    for (const schema of ['core', 'public']) {
      await sql.unsafe(`GRANT USAGE ON SCHEMA ${schema} TO snowflake_readonly`)
      await sql.unsafe(`GRANT SELECT ON ALL TABLES IN SCHEMA ${schema} TO snowflake_readonly`)
      // Cover future tables created by the app user
      await sql.unsafe(`
        ALTER DEFAULT PRIVILEGES IN SCHEMA ${schema}
        GRANT SELECT ON TABLES TO snowflake_readonly
      `)
    }

    console.log(`\nRead-only user created/updated successfully.\n`)
    if (env === 'local') {
      console.log(`Add this to .env.local:`)
      console.log(`  READONLY_DATABASE_URL=${readonlyUrl}`)
    } else {
      console.log(`Store this in SSM at /gourmise/${env}/readonly_database_url:`)
      console.log(`  ${readonlyUrl}\n`)
      console.log(`Run:`)
      console.log(`  aws ssm put-parameter --region ${AWS_REGION} --name /gourmise/${env}/readonly_database_url --value '${readonlyUrl}' --type SecureString --overwrite`)
    }
  } finally {
    await sql.end()
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
