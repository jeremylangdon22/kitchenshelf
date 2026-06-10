import Fastify from 'fastify'
import cors from '@fastify/cors'
import { clerkPlugin } from '@clerk/fastify'
import { fastifyTRPCPlugin, type FastifyTRPCPluginOptions } from '@trpc/server/adapters/fastify'
import fastifySwagger from '@fastify/swagger'
import fastifySwaggerUi from '@fastify/swagger-ui'
import { generateOpenApiDocument, fastifyTRPCOpenApiPlugin } from 'trpc-to-openapi'
import { appRouter } from './router'
import { createContext } from './trpc'
import { registerClerkWebhook } from './webhooks/clerk'
import type { AppRouter } from './router'

const openApiDocument = generateOpenApiDocument(appRouter, {
  title: 'Gourmise API',
  version: '1.0.0',
  baseUrl: process.env.API_BASE_URL ?? 'http://localhost:3002',
  tags: ['Waitlist', 'Admin', 'Chef', 'Recipes', 'References', 'Shop'],
  securitySchemes: {
    bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
  },
})

export function buildApp() {
  const app = Fastify({
    logger: {
      timestamp: () => `,"time":"${new Date().toISOString()}"`,
    },
    // Required for Clerk webhook signature verification; 10MB matches API Gateway's hard limit
    bodyLimit: 10 * 1024 * 1024,
  })

  const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:3000,http://localhost:3001,http://localhost:3003').split(',')

  app.register(cors, {
    origin: allowedOrigins,
    credentials: true,
  })

  // Short-circuit /healthz before Clerk's onRequest hook runs.
  // @clerk/fastify@2+ validates the publishable key on every request;
  // returning early here prevents that validation from running on the
  // health check route (which has no auth context).
  app.addHook('onRequest', async (request, reply) => {
    if (request.url === '/healthz') {
      reply.header('Access-Control-Allow-Origin', '*')
      await reply.send({ status: 'ok', sha: process.env.GIT_SHA })
    }
  })

  app.register(clerkPlugin)

  app.register(fastifyTRPCPlugin, {
    prefix: '/trpc',
    trpcOptions: {
      router: appRouter,
      createContext,
      onError({ path, error }) {
        app.log.error({ path, err: error }, 'tRPC error')
      },
    } satisfies FastifyTRPCPluginOptions<AppRouter>['trpcOptions'],
  })

  registerClerkWebhook(app)

  app.get('/openapi.json', () => openApiDocument)

  app.register(fastifyTRPCOpenApiPlugin, {
    router: appRouter,
    createContext,
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  app.register(fastifySwagger, { openapi: openApiDocument as any })

  app.register(fastifySwaggerUi, {
    routePrefix: '/docs',
    uiConfig: { url: '/openapi.json', deepLinking: true, persistAuthorization: true },
  })

  return app
}
