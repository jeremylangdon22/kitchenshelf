---
name: Vercel build — @gourmise/ui has no build step
description: @gourmise/ui exposes TypeScript source directly; no tsc build needed; consumers use transpilePackages
type: feedback
---
`@gourmise/ui` has `"main": "./src/index.ts"` and no tsconfig. Consuming apps (`app`, `admin`) use `transpilePackages: ['@gourmise/ui']` in their next.config.ts to compile it — no separate build step needed for the ui package.

**Why:** A vestigial `build: "tsc"` script with no `typescript` devDep was masked by Turbo remote cache. When the lockfile changed (unpdf added in the PDF import commit), the cache busted and Vercel deployments for `app` and `admin` started failing. `www` was unaffected because it doesn't depend on `@gourmise/ui`.

**How to apply:** If `@gourmise/ui` ever gets a `build` script again, it needs a tsconfig and `typescript` in devDependencies. Otherwise, leave it without a build step.
