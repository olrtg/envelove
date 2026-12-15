import {
  HeadContent,
  ScriptOnce,
  Scripts,
  createRootRouteWithContext,
} from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { TanStackDevtools } from '@tanstack/react-devtools'

import TanStackQueryDevtools from '../integrations/tanstack-query/devtools'

import appCss from '../styles.css?url'
import figtreeUrl from '@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2?url'
import spaceGroteskUrl from '@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2?url'
import {
  AmountPrivacy,
  useDeviceAmountPrivacy,
} from '#/hooks/use-amount-privacy'

import { themeScript } from '#/lib/theme'
import { defineCustomClientStrategy, getLocale } from '#/paraglide/runtime'

import type { QueryClient } from '@tanstack/react-query'

interface MyRouterContext {
  queryClient: QueryClient
}

// The browser uses the language the server rendered, so hydration never
// switches languages.
if (typeof document !== 'undefined') {
  defineCustomClientStrategy('custom-document', {
    getLocale: () => document.documentElement.lang || undefined,
    setLocale: () => {},
  })
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        // Let the software keyboard shrink the layout (Android), so bottom
        // inputs such as the chat composer stay above it.
        content:
          'width=device-width, initial-scale=1, interactive-widget=resizes-content',
      },
      // The theme script keeps this in sync with the light or dark theme.
      { name: 'theme-color', content: '#ffffff' },
      {
        title: 'Envelove',
      },
    ],
    links: [
      {
        rel: 'stylesheet',
        href: appCss,
      },
      // Fetch the fonts alongside the stylesheet instead of after it, so the
      // first paint already uses them.
      ...[figtreeUrl, spaceGroteskUrl].map((href) => ({
        rel: 'preload',
        href,
        as: 'font',
        type: 'font/woff2',
        crossOrigin: 'anonymous' as const,
      })),
    ],
  }),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  const hidden = useDeviceAmountPrivacy()
  return (
    <html lang={getLocale()} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <ScriptOnce>{themeScript}</ScriptOnce>
        <AmountPrivacy value={hidden}>{children}</AmountPrivacy>
        {!hidden && (
          <TanStackDevtools
            config={{
              position: 'bottom-right',
            }}
            plugins={[
              {
                name: 'Tanstack Router',
                render: <TanStackRouterDevtoolsPanel />,
              },
              TanStackQueryDevtools,
            ]}
          />
        )}
        <Scripts />
      </body>
    </html>
  )
}
