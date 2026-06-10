import { router } from './trpc'
export { createTRPCContext } from './trpc'
export type { Context } from './trpc'
import { waitlistRouter } from './routers/waitlist'
import { adminRouter } from './routers/admin'
import { recipeRouter } from './routers/recipe'
import { chefRouter } from './routers/chef'
import { referenceRouter } from './routers/reference'
import { groceryRouter } from './routers/grocery'

export const appRouter = router({
  waitlist: waitlistRouter,
  admin: adminRouter,
  recipe: recipeRouter,
  chef: chefRouter,
  reference: referenceRouter,
  grocery: groceryRouter,
})

export type AppRouter = typeof appRouter
