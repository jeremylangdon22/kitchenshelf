import { createClerkClient } from '@clerk/backend'

function getClerkClient() {
  return createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY! })
}

export async function addToClerkAllowlist(emailAddress: string): Promise<void> {
  const clerk = getClerkClient()
  await clerk.allowlistIdentifiers.createAllowlistIdentifier({
    identifier: emailAddress,
    notify: false,
  })
}
