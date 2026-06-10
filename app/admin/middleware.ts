import { clerkMiddleware } from '@clerk/nextjs/server'

// All admin routes require authentication (adminProcedure in Fastify enforces isAdmin)
export default clerkMiddleware(async (auth) => {
  await auth.protect()
})

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
}
