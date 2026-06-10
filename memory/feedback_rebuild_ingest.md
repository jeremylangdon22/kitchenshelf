---
name: Rebuild @gourmise/ingest after changes
description: @gourmise/ingest compiles to dist/ — must rebuild before testing locally
type: feedback
---

After editing any file in `lib/ingest/src/`, run `pnpm build` inside `lib/ingest/` before restarting the API. The API imports from `dist/index.js` (not the TypeScript source), so changes are invisible until the package is recompiled.

**Why:** `lib/ingest/package.json` has `"main": "dist/index.js"` with a build step (`tsc`). Unlike `@gourmise/ui` which uses `transpilePackages`, ingest ships compiled output.

**How to apply:** Any time a lib/ingest change isn't taking effect locally (even after API restart), check whether `pnpm build` was run in `lib/ingest/`.
