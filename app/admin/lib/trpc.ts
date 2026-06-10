import { createTRPCReact } from '@trpc/react-query'
import type { AppRouter } from '@gourmise/api'

export const trpc = createTRPCReact<AppRouter>()
