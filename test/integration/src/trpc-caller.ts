import { appRouter } from '@gourmise/api'
import type { Context } from '@gourmise/api'

export function makePublicCaller() {
  return appRouter.createCaller({ userId: null, chef: null })
}

export function makeUserCaller(userId: string) {
  return appRouter.createCaller({ userId, chef: null })
}

export function makeProtectedCaller(chef: NonNullable<Context['chef']>) {
  return appRouter.createCaller({ userId: chef.externalUid, chef })
}

export function makeAdminCaller(chef: NonNullable<Context['chef']>) {
  return appRouter.createCaller({ userId: chef.externalUid, chef })
}
