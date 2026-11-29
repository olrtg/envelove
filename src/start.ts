import {
  createCsrfMiddleware,
  createMiddleware,
  createStart,
} from '@tanstack/react-start'

import { withRequestLocale } from '#/lib/locale.server'

// Start only adds its default CSRF check when there is no src/start.ts.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === 'serverFn',
})

const localeMiddleware = createMiddleware().server(({ request, next }) =>
  withRequestLocale(request, next),
)

export const startInstance = createStart(() => ({
  requestMiddleware: [csrfMiddleware, localeMiddleware],
}))
