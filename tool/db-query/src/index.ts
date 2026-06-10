import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { SSMClient, GetParameterCommand } from '@aws-sdk/client-ssm'
import postgres from 'postgres'

const AWS_REGION = 'us-west-2'
const REPO_ROOT = join(__dirname, '..', '..', '..')

function getLocalReadonlyUrl(): string {
  const envFile = readFileSync(join(REPO_ROOT, '.env.local'), 'utf8')
  const match = envFile.match(/^READONLY_DATABASE_URL=(.+)$/m)
  if (!match) throw new Error('READONLY_DATABASE_URL not found in .env.local — run: pnpm --filter @gourmise/scripts create-readonly-user --env local')
  return match[1].trim()
}

async function getSsmReadonlyUrl(env: 'staging' | 'prod'): Promise<string> {
  const ssm = new SSMClient({ region: AWS_REGION })
  let res
  try {
    res = await ssm.send(new GetParameterCommand({
      Name: `/gourmise/${env}/readonly_database_url`,
      WithDecryption: true,
    }))
  } catch (err) {
    const name = err instanceof Error ? err.name : ''
    if (name === 'ParameterNotFound' || name === 'ParameterNotFoundException') {
      throw new Error(`SSM parameter /gourmise/${env}/readonly_database_url not found — run: pnpm --filter @gourmise/scripts create-readonly-user --env ${env} --superuser-url <url>`)
    }
    throw err
  }
  const url = res.Parameter?.Value
  if (!url) throw new Error(`readonly_database_url not found in SSM for env=${env}`)
  return url
}

async function runQuery(connectionString: string, sql: string): Promise<unknown> {
  const isLocal = connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
  const db = postgres(connectionString, {
    ssl: isLocal ? false : 'require',
    max: 1,
    connection: { search_path: 'core,public' },
  })
  try {
    return await db.unsafe(sql)
  } finally {
    await db.end()
  }
}

const server = new Server(
  { name: 'db-query', version: '0.0.1' },
  { capabilities: { tools: {} } },
)

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'query_local',
      description: 'Run a read-only SQL query against the local Gourmise database (gourmise_local). Uses snowflake_readonly credentials.',
      inputSchema: {
        type: 'object',
        properties: { sql: { type: 'string', description: 'SQL query to execute (SELECT only)' } },
        required: ['sql'],
      },
    },
    {
      name: 'query_staging',
      description: 'Run a read-only SQL query against the staging Gourmise database (gourmise_staging). Uses snowflake_readonly credentials.',
      inputSchema: {
        type: 'object',
        properties: { sql: { type: 'string', description: 'SQL query to execute (SELECT only)' } },
        required: ['sql'],
      },
    },
    {
      name: 'query_prod',
      description: 'Run a read-only SQL query against the production Gourmise database (gourmise_prod). Uses snowflake_readonly credentials.',
      inputSchema: {
        type: 'object',
        properties: { sql: { type: 'string', description: 'SQL query to execute (SELECT only)' } },
        required: ['sql'],
      },
    },
  ],
}))

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params
  const sql = (args as { sql: string }).sql

  try {
    let connectionString: string
    if (name === 'query_local') {
      connectionString = getLocalReadonlyUrl()
    } else if (name === 'query_staging') {
      connectionString = await getSsmReadonlyUrl('staging')
    } else if (name === 'query_prod') {
      connectionString = await getSsmReadonlyUrl('prod')
    } else {
      return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true }
    }

    const rows = await runQuery(connectionString, sql)
    return { content: [{ type: 'text', text: JSON.stringify(rows, null, 2) }] }
  } catch (err) {
    console.error('[db-query] tool error:', err)
    const message = err instanceof Error ? err.message : JSON.stringify(err)
    return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true }
  }
})

async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
