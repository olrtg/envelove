//  @ts-check

import { tanstackConfig } from '@tanstack/eslint-config'

export default [
  ...tanstackConfig,
  {
    rules: {
      'import/no-cycle': 'off',
      'import/order': 'off',
      'sort-imports': 'off',
      '@typescript-eslint/array-type': 'off',
      '@typescript-eslint/require-await': 'off',
      'pnpm/json-enforce-catalog': 'off',
    },
  },
  {
    // Browsers expose these only in secure contexts (HTTPS or localhost), so
    // they are undefined for self-hosters on plain HTTP LAN addresses.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/*.server.ts', '**/*.test.ts', 'src/db/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[property.name='randomUUID']",
          message:
            'crypto.randomUUID() is undefined over plain HTTP on LAN addresses. Use createId() from #/lib/id (Nano ID) and validate with z.nanoid().',
        },
        {
          selector: "MemberExpression[property.name='subtle']",
          message:
            'crypto.subtle is undefined over plain HTTP on LAN addresses. Hash on the server with node:crypto.',
        },
        {
          selector:
            "MemberExpression:matches([object.name='navigator'], [object.property.name='navigator'])[property.name=/^(clipboard|credentials|mediaDevices|serviceWorker|share|storage|wakeLock)$/]",
          message:
            'This navigator API is undefined over plain HTTP on LAN addresses. Guard it with window.isSecureContext and keep the feature working without it.',
        },
      ],
    },
  },
  {
    ignores: [
      '.output/**',
      '.amp/**',
      'src/paraglide/**',
      'eslint.config.js',
      'prettier.config.js',
    ],
  },
]
