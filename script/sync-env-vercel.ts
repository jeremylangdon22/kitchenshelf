/**
 * sync-env-vercel.ts
 *
 * Reads secrets from AWS SSM and upserts them as Vercel environment variables
 * for all three Gourmise frontend projects (www, app, admin).
 *
 * Usage:
 *   pnpm --filter @gourmise/scripts sync-env-vercel --env prod
 *   pnpm --filter @gourmise/scripts sync-env-vercel --env staging
 *   pnpm --filter @gourmise/scripts sync-env-vercel --env prod --project admin
 *
 * Required SSM parameters:
 *   /gourmise/vercel/token
 *   /gourmise/{env}/clerk_secret_key
 *   /gourmise/{env}/clerk_publishable_key
 *   /gourmise/{env}/clerk_webhook_secret
 *   /gourmise/{env}/turnstile_site_key
 */

import { SSMClient, GetParameterCommand } from '@aws-sdk/client-ssm'

const AWS_REGION = 'us-west-2'

const PROJECTS = {
  prod: {
    www:   'prj_Rtdzmj1pFCL6gTg6mnT8enV32MRq',
    app:   'prj_3H5locEL62DmEPLlz2lbG4BQ9Vyx',
    admin: 'prj_1rpO3pMPqoNEWIiAhL8ihVR9OWZR',
  },
  staging: {
    www:   'prj_jtGeusiqaRxAGZI86bO1cjYQSq32',
    app:   'prj_LnqZCkB7sdNBc88VMWd2rZt3pYky',
    admin: 'prj_sTF0Kbcjdd4VQOBjAZemFGxv2sbw',
  },
} as const

type ProjectName = keyof typeof PROJECTS['prod']
type VarSource =
  | { type: 'ssm';    suffix: string }
  | { type: 'static'; value: string  }

function buildProjectVars(env: 'prod' | 'staging'): Record<ProjectName, Record<string, VarSource>> {
  const apiUrl = env === 'prod' ? 'https://api.gourmise.net' : 'https://api-staging.gourmise.net'
  const wwwUrl = env === 'prod' ? 'https://www.gourmise.net' : 'https://www-staging.gourmise.net'
  const appUrl = env === 'prod' ? 'https://app.gourmise.net' : 'https://app-staging.gourmise.net'

  return {
    www: {
      CLERK_SECRET_KEY:                  { type: 'ssm',    suffix: 'clerk_secret_key' },
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: { type: 'ssm',    suffix: 'clerk_publishable_key' },
      NEXT_PUBLIC_TURNSTILE_SITE_KEY:    { type: 'ssm',    suffix: 'turnstile_site_key' },
      NEXT_PUBLIC_API_URL:               { type: 'static', value:  apiUrl },
    },
    app: {
      CLERK_SECRET_KEY:                  { type: 'ssm',    suffix: 'clerk_secret_key' },
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: { type: 'ssm',    suffix: 'clerk_publishable_key' },
      CLERK_WEBHOOK_SECRET:              { type: 'ssm',    suffix: 'clerk_webhook_secret' },
NEXT_PUBLIC_API_URL:               { type: 'static', value:  apiUrl },
      NEXT_PUBLIC_WWW_URL:               { type: 'static', value:  wwwUrl },
    },
    admin: {
      CLERK_SECRET_KEY:                  { type: 'ssm',    suffix: 'clerk_secret_key' },
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: { type: 'ssm',    suffix: 'clerk_publishable_key' },
      NEXT_PUBLIC_API_URL:               { type: 'static', value:  apiUrl },
      NEXT_PUBLIC_APP_URL:               { type: 'static', value:  appUrl },
    },
  }
}

async function main() {
  const { env, project } = parseArgs()
  const vercelTarget = env === 'prod' ? 'production' : 'preview'
  // Prod uses production only. Staging uses both: Vercel treats pushes to main
  // as production deployments for each project, but PR/branch builds are preview.
  const vercelTargets = env === 'prod' ? ['production'] : ['production', 'preview']
  const ssmPrefix    = `/gourmise/${env}`

  const ssm          = new SSMClient({ region: AWS_REGION })
  const vercelToken  = await getParam(ssm, '/gourmise/vercel/token') as string
  const projectVars  = buildProjectVars(env)
  const projectNames = project ? [project] : (Object.keys(PROJECTS[env]) as ProjectName[])

  // Cache SSM values so we don't fetch the same param multiple times
  const ssmCache = new Map<string, string>()

  for (const name of projectNames) {
    const projectId = PROJECTS[env][name]
    const vars      = projectVars[name]

    console.log(`\n── ${name} (${env}) ──`)

    // Resolve all values
    const resolved: Array<{ key: string; value: string }> = []
    for (const [key, source] of Object.entries(vars)) {
      if (source.type === 'static') {
        resolved.push({ key, value: source.value })
      } else {
        const paramPath = `${ssmPrefix}/${source.suffix}`
        if (!ssmCache.has(paramPath)) {
          const val = await getParam(ssm, paramPath, { optional: true })
          if (val === null) {
            console.warn(`  warn  SSM ${paramPath} not found — skipping ${key}`)
            continue
          }
          ssmCache.set(paramPath, val)
        }
        resolved.push({ key, value: ssmCache.get(paramPath)! })
      }
    }

    // Fetch existing Vercel env vars for this target
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const existing = await vercelFetch(vercelToken, `GET /v9/projects/${projectId}/env?target=${vercelTarget}`) as any
    const existingByKey = new Map<string, string>(
      /* eslint-disable @typescript-eslint/no-explicit-any */
      (existing.envs ?? [])
        .filter((e: any) => e.target?.includes(vercelTarget))
        .map((e: any) => [e.key, e.id] as [string, string])
      /* eslint-enable @typescript-eslint/no-explicit-any */
    )

    // Upsert each var
    for (const { key, value } of resolved) {
      const existingId = existingByKey.get(key)
      if (existingId) {
        await vercelFetch(vercelToken, `PATCH /v9/projects/${projectId}/env/${existingId}`, { value, target: vercelTargets })
        console.log(`  update  ${key}`)
      } else {
        await vercelFetch(vercelToken, `POST /v10/projects/${projectId}/env`, {
          key,
          value,
          type: 'encrypted',
          target: vercelTargets,
        })
        console.log(`  create  ${key}`)
      }
    }
  }

  console.log('\nDone.')
}

async function getParam(ssm: SSMClient, name: string, opts?: { optional?: boolean }): Promise<string | null> {
  try {
    const res = await ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true }))
    return res.Parameter?.Value ?? null
  } catch (e: unknown) {
    const err = e as { message?: string; name?: string }
    if (opts?.optional && err.name === 'ParameterNotFound') return null
    if (err.message?.includes('session has expired') || err.name === 'ExpiredTokenException') {
      throw new Error(`AWS session expired — run: aws login --region us-west-2`)
    }
    throw new Error(`Failed to read SSM parameter ${name}: ${err.message}`)
  }
}

async function vercelFetch(token: string, route: string, body?: object) {
  const [method, path] = route.split(' ')
  const res = await fetch(`https://api.vercel.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Vercel API ${method} ${path} failed (${res.status}): ${text}`)
  }
  return res.json()
}

function parseArgs(): { env: 'prod' | 'staging'; project: ProjectName | null } {
  const args = process.argv.slice(2)

  const envIdx = args.indexOf('--env')
  const envVal = envIdx !== -1 ? args[envIdx + 1] : undefined
  if (envVal !== 'prod' && envVal !== 'staging') {
    console.error('Usage: sync-env-vercel --env prod|staging [--project www|app|admin]')
    process.exit(1)
  }

  const projIdx = args.indexOf('--project')
  const projVal = projIdx !== -1 ? args[projIdx + 1] : undefined
  if (projVal !== undefined && !(projVal in PROJECTS[envVal])) {
    console.error(`--project must be one of: ${Object.keys(PROJECTS).join(', ')}`)
    process.exit(1)
  }

  return { env: envVal, project: (projVal as ProjectName) ?? null }
}

main().catch(err => {
  console.error('Error:', err.message)
  process.exit(1)
})
