import { eq } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '#/db'
import { user } from '#/db/schema'
import { verifyApiKey } from '#/lib/auth'
import { emailAllowed, revokeAccess } from '#/lib/auth-allowlist.server'

// Errors scripts can branch on by code. Messages stay in English, since they
// are read by developers and logged, not shown in the app.
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly headers?: Record<string, string>,
  ) {
    super(message)
  }
}

export type ApiUser = typeof user.$inferSelect

function json(body: unknown, init?: ResponseInit) {
  const response = Response.json(body, init)
  response.headers.set('Cache-Control', 'no-store')
  return response
}

function readKey(request: Request) {
  const authorization = request.headers.get('authorization')
  const bearer = authorization?.match(/^Bearer\s+(\S+)\s*$/i)?.[1]
  return bearer ?? request.headers.get('x-api-key')?.trim() ?? null
}

export async function requireApiUser(request: Request): Promise<ApiUser> {
  const key = readKey(request)
  if (!key) {
    throw new ApiError(
      401,
      'unauthorized',
      'Send an API key from Settings as "Authorization: Bearer <key>".',
    )
  }

  const result = await verifyApiKey(key)
  if (!result.valid || !result.key) {
    if (result.error?.code === 'RATE_LIMITED') {
      const details = (result.error as { details?: { tryAgainIn?: number } })
        .details
      const seconds = Math.max(1, Math.ceil((details?.tryAgainIn ?? 0) / 1000))
      throw new ApiError(
        429,
        'rate_limited',
        'This key made too many requests. Try again later.',
        { 'Retry-After': String(seconds) },
      )
    }
    throw new ApiError(
      401,
      'invalid_api_key',
      'This API key is invalid, expired, or revoked.',
    )
  }

  // An owner removed from AUTH_ALLOWED_EMAILS loses their keys for good, even
  // if the address is allowed again later.
  const owner = db
    .select()
    .from(user)
    .where(eq(user.id, result.key.referenceId))
    .get()
  if (!owner || !emailAllowed(owner.email)) {
    if (owner) revokeAccess(owner.id)
    throw new ApiError(
      401,
      'invalid_api_key',
      'This API key is invalid, expired, or revoked.',
    )
  }
  return owner
}

// Wraps a /api/v1 server route handler: checks the key, sends the handler's
// result as { data }, and turns failures into { error: { code, message } }.
type RouteArgs = { request: Request; params: Record<string, string> }

export function apiRoute(
  handler: (args: RouteArgs & { user: ApiUser }) => unknown,
  { status = 200 }: { status?: number } = {},
) {
  return async (args: RouteArgs) => {
    try {
      const owner = await requireApiUser(args.request)
      return json({ data: await handler({ ...args, user: owner }) }, { status })
    } catch (error) {
      if (error instanceof ApiError) {
        return json(
          { error: { code: error.code, message: error.message } },
          { status: error.status, headers: error.headers },
        )
      }
      console.error(error)
      return json(
        { error: { code: 'internal_error', message: 'Something went wrong.' } },
        { status: 500 },
      )
    }
  }
}

// Fallbacks so scripts get JSON instead of the app's HTML page.
export const methodNotAllowed = () =>
  json(
    {
      error: {
        code: 'method_not_allowed',
        message: 'This path does not support that method.',
      },
    },
    { status: 405 },
  )

export const notFound = () =>
  json(
    { error: { code: 'not_found', message: 'No such API path.' } },
    { status: 404 },
  )

function parse<T>(schema: z.ZodType<T>, value: unknown) {
  const result = schema.safeParse(value)
  if (result.success) return result.data
  // Zod always reports at least one issue on failure.
  const issue = result.error.issues[0]
  const path = issue.path.join('.')
  throw new ApiError(
    400,
    'invalid_request',
    path ? `${path}: ${issue.message}` : issue.message,
  )
}

export async function readBody<T>(request: Request, schema: z.ZodType<T>) {
  let value: unknown
  try {
    value = await request.json()
  } catch {
    throw new ApiError(400, 'invalid_json', 'The request body must be JSON.')
  }
  return parse(schema, value)
}

export function readQuery<T>(request: Request, schema: z.ZodType<T>) {
  return parse(schema, Object.fromEntries(new URL(request.url).searchParams))
}
