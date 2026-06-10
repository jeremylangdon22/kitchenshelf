import { build } from 'esbuild'
import { mkdirSync } from 'fs'

mkdirSync('dist', { recursive: true })

await build({
  entryPoints: ['src/lambda.ts'],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: 'dist/bundle.js',
  external: [
    // AWS SDK v3 is available in the Lambda runtime
    '@aws-sdk/*',
  ],
  define: {
    'process.env.GIT_SHA': JSON.stringify(process.env.GIT_SHA ?? 'dev'),
  },
})
