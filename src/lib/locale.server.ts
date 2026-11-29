import { auth } from '#/lib/auth'
import { defineCustomServerStrategy } from '#/paraglide/runtime'
import { paraglideMiddleware } from '#/paraglide/server'

// A signed-in user's saved language wins over the cookie and the browser.
defineCustomServerStrategy('custom-account', {
  getLocale: async (request) => {
    if (!request?.headers.get('cookie')) return undefined
    const session = await auth.api.getSession({ headers: request.headers })
    return session?.user.locale ?? undefined
  },
})

// Runs the request with its language, so server rendering and server
// functions both translate with it.
export function withRequestLocale<T>(request: Request, next: () => T) {
  return paraglideMiddleware(request, next)
}
