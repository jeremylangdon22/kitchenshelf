/**
 * redeploy-vercel.ts
 *
 * Triggers a Vercel redeploy for Gourmise frontend projects by finding
 * the latest deployment and redeploying it.
 *
 * Usage:
 *   pnpm --filter @gourmise/scripts redeploy-vercel --env prod
 *   pnpm --filter @gourmise/scripts redeploy-vercel --env staging
 *   pnpm --filter @gourmise/scripts redeploy-vercel --env prod    --project www
 *   pnpm --filter @gourmise/scripts redeploy-vercel --env prod    --project app
 *   pnpm --filter @gourmise/scripts redeploy-vercel --env prod    --project admin
 *   pnpm --filter @gourmise/scripts redeploy-vercel --env staging --project www
 *   pnpm --filter @gourmise/scripts redeploy-vercel --env staging --project app
 *   pnpm --filter @gourmise/scripts redeploy-vercel --env staging --project admin
 *
 * Required SSM parameters:
 *   /gourmise/vercel/token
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

async function main() {
  const { env, project } = parseArgs()
  const vercelTarget  = env === 'prod' ? 'production' : 'preview'

  const ssm          = new SSMClient({ region: AWS_REGION })
  const vercelToken  = await getParam(ssm, '/gourmise/vercel/token')
  const projectNames = project ? [project] : (Object.keys(PROJECTS[env]) as ProjectName[])

  for (const name of projectNames) {
    const projectId = PROJECTS[env][name]
    console.log(`\n── ${name} (${env}) ──`)

    // Get latest deployment for this target
    const deploymentsRes = await vercelFetch(
      vercelToken,
      `GET /v6/deployments?projectId=${projectId}&target=${vercelTarget}&limit=1`,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ) as any
    const latest = deploymentsRes?.deployments?.[0]
    if (!latest) {
      console.log('  no deployments found — skipping')
      continue
    }

    console.log(`  latest: ${latest.uid} (${latest.url})`)

    // Redeploy it
    await vercelFetch(vercelToken, `POST /v13/deployments?forceNew=1&skipAutoAssignCustomDomains=0`, {
      deploymentId: latest.uid,
      name: latest.name,
      target: vercelTarget,
    })

    console.log(`  redeploying...`)
  }

  console.log('\nDone. Check Vercel dashboard for deployment status.')
}

async function getParam(ssm: SSMClient, name: string): Promise<string> {
  try {
    const res = await ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true }))
    return res.Parameter?.Value ?? (() => { throw new Error(`SSM parameter ${name} has no value`) })()
  } catch (e: unknown) {
    const err = e as { message?: string; name?: string }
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
    console.error('Usage: redeploy-vercel --env prod|staging [--project www|app|admin]')
    process.exit(1)
  }

  const projIdx = args.indexOf('--project')
  const projVal = projIdx !== -1 ? args[projIdx + 1] : undefined
  if (projVal !== undefined && !(projVal in PROJECTS[envVal])) {
    console.error(`--project must be one of: ${Object.keys(PROJECTS[envVal]).join(', ')}`)
    process.exit(1)
  }

  return { env: envVal, project: (projVal as ProjectName) ?? null }
}

main().catch(err => {
  console.error('Error:', err.message)
  process.exit(1)
})
