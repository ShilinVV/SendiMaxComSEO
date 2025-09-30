import eslintPluginAstro from 'eslint-plugin-astro'
import tseslint from 'typescript-eslint'

export default [
  ...eslintPluginAstro.configs.recommended,
  {
    // TypeScript overrides for Astro files
    files: ['**/*.astro'],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
      },
    },
    rules: {
      // You can add TS-specific rules or overrides here
    },
  },
]
