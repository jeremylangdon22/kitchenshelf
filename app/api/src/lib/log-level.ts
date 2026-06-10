import { getDb } from '@gourmise/db'

export async function getLogLevel(sql: ReturnType<typeof getDb>, chefId: number): Promise<'normal' | 'verbose'> {
  const rows = await sql<Array<{ value: string }>>`
    SELECT value FROM chef_setting WHERE chef_id = ${chefId} AND key = 'log_level'
  `
  return (rows[0]?.value ?? 'normal') as 'normal' | 'verbose'
}
