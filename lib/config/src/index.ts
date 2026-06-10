function required(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing required environment variable: ${name}`)
  return value
}

function optional(name: string): string | undefined {
  return process.env[name]
}

export const config = {
  node: {
    env: (process.env.NODE_ENV ?? 'development') as 'development' | 'staging' | 'production' | 'test',
  },
  db: {
    url: required('DATABASE_URL'),
  },
  clerk: {
    publishableKey: required('CLERK_PUBLISHABLE_KEY'),
    secretKey: required('CLERK_SECRET_KEY'),
  },
  aws: {
    region: required('AWS_REGION'),
  },
  snowflake: {
    stage: required('SNOWFLAKE_STAGE'),
  },
  cortex: {
    model: optional('CORTEX_MODEL') ?? 'mistral-large',
  },
} as const

export type Config = typeof config
