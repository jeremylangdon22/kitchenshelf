// @ts-check
import tseslint from 'typescript-eslint'
import nextConfig from 'eslint-config-next'

const nextApps = ['app/admin', 'app/app', 'app/www']

function scopeToNextApps(config) {
  if (config.ignores) return null
  return {
    ...config,
    files: nextApps.flatMap(dir => config.files.map(p => `${dir}/${p}`)),
  }
}

export default [
  {
    ignores: ['**/dist/**', '**/.next/**', '**/node_modules/**', '**/*.d.ts'],
  },
  ...tseslint.configs.recommended,
  ...nextConfig.map(scopeToNextApps).filter(Boolean),
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', {
        varsIgnorePattern: '^_',
        argsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
      }],
      // "latest ref" pattern (ref.current = value during render) is intentional in tRPC providers
      'react-hooks/refs': 'off',
      // React Compiler is not in use — suppress react-hooks v7 rules that require it
      'react-compiler/react-compiler': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
      'react-hooks/set-state-in-effect': 'off',
    },
  },
]
