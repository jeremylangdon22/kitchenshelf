import postgres from 'postgres'

let _sql: ReturnType<typeof postgres> | undefined
let _publicSql: ReturnType<typeof postgres> | undefined

function createClient(connectionString: string) {
  const isLocal = connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
  return postgres(connectionString, {
    ssl: isLocal ? false : 'require',
    connection: { search_path: 'core,public' },
  })
}

export function getDb(): ReturnType<typeof postgres> {
  if (!_sql) {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) throw new Error('DATABASE_URL is not set')
    _sql = createClient(connectionString)
  }
  return _sql
}

export function getPublicDb(): ReturnType<typeof postgres> {
  if (!_publicSql) {
    const connectionString = process.env.PUBLIC_DATABASE_URL
    if (!connectionString) throw new Error('PUBLIC_DATABASE_URL is not set')
    _publicSql = createClient(connectionString)
  }
  return _publicSql
}
