import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { nitro } from 'nitro/vite'
import { paraglideVitePlugin } from '@inlang/paraglide-js'

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    devtools(),
    paraglideVitePlugin({
      project: './project.inlang',
      outdir: './src/paraglide',
      emitTsDeclarations: true,
      // Plain files on disk, so tests and scripts run without Vite.
      outputStructure: 'message-modules',
      // The server picks the language from the saved account setting, the
      // cookie, or Accept-Language; the browser then reads it from <html lang>.
      // Keep in sync with the i18n script in package.json.
      strategy: [
        'custom-account',
        'custom-document',
        'cookie',
        'preferredLanguage',
        'baseLocale',
      ],
    }),
    nitro({
      plugins: ['./src/lib/auth-allowlist.server.ts'],
      handlers: [
        {
          route: '',
          middleware: true,
          handler: './src/lib/request-size.server.ts',
        },
      ],
    }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
})

export default config
