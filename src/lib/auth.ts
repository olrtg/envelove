import { apiKey } from '@better-auth/api-key'
import { betterAuth } from 'better-auth'
import { sql } from 'drizzle-orm'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { emailOTP } from 'better-auth/plugins'
import { tanstackStartCookies } from 'better-auth/tanstack-start'

import { db } from '#/db'
import * as schema from '#/db/schema'
import { insertPlan } from '#/features/plans/plans.server'
import { emailAllowed, revokeAccess } from '#/lib/auth-allowlist.server'
import { sendSignInCodeEmail } from '#/lib/email.server'
import { appVersion } from '#/lib/release'
import { m } from '#/paraglide/messages'

const hour = 60 * 60 * 1000

// Self-hosters opt in to a per-key limit on /api/v1 requests; unset means none.
const apiRateLimit = parseApiRateLimit(process.env.API_RATE_LIMIT_PER_HOUR)

function parseApiRateLimit(value: string | undefined) {
  const trimmed = value?.trim()
  if (!trimmed) return null
  if (!/^[1-9]\d*$/.test(trimmed)) {
    throw new Error(
      'API_RATE_LIMIT_PER_HOUR must be a positive whole number, or unset for no limit.',
    )
  }
  return Number(trimmed)
}

// The plugin copies the limit onto each key when it is created, so bring keys
// made under an older setting up to date before checking one.
export function verifyApiKey(key: string) {
  if (apiRateLimit !== null) {
    db.update(schema.apikey)
      .set({
        rateLimitEnabled: true,
        rateLimitMax: apiRateLimit,
        rateLimitTimeWindow: hour,
      })
      .where(
        sql`${schema.apikey.rateLimitEnabled} is not 1
        or ${schema.apikey.rateLimitMax} is not ${apiRateLimit}
        or ${schema.apikey.rateLimitTimeWindow} is not ${hour}`,
      )
      .run()
  }
  return auth.api.verifyApiKey({ body: { key } })
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'sqlite',
    schema,
  }),
  emailAndPassword: {
    enabled: false,
  },
  user: {
    additionalFields: {
      locale: { type: 'string', required: false, input: false },
      theme: { type: 'string', required: false, input: false },
      // New accounts start on the running version, so they see no notes.
      lastSeenVersion: {
        type: 'string',
        required: false,
        input: false,
        defaultValue: appVersion,
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      switch (ctx.path) {
        case '/email-otp/send-verification-otp':
          // Give the same answer without storing or mailing a code.
          if (ctx.body.type !== 'sign-in' || !emailAllowed(ctx.body.email)) {
            return ctx.json({ success: true })
          }
          break
        case '/sign-in/email-otp':
          if (!emailAllowed(ctx.body.email)) {
            throw new APIError('BAD_REQUEST', {
              message: m.auth_invalid_code(),
            })
          }
          break
        case '/get-session':
        case '/sign-out':
          break
        default:
          // The app uses no other public account-management endpoints.
          if (ctx.request) throw new APIError('NOT_FOUND')
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (
        ctx.path === '/get-session' &&
        ctx.context.session &&
        !emailAllowed(ctx.context.session.user.email)
      ) {
        revokeAccess(ctx.context.session.user.id)
        return ctx.json(null)
      }
    }),
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          insertPlan({ ownerId: user.id, name: 'My plan', countryCode: 'US' })
        },
      },
    },
  },
  plugins: [
    emailOTP({
      allowedAttempts: 3,
      expiresIn: 60 * 10,
      otpLength: 6,
      rateLimit: {
        window: 60,
        max: 5,
      },
      sendVerificationOTP: async ({ email, otp, type }) => {
        if (type !== 'sign-in') {
          throw new Error(`Unsupported email OTP type: ${type}`)
        }

        await sendSignInCodeEmail({ email, otp })
      },
      storeOTP: 'hashed',
    }),
    // Keys for scripts calling /api/v1. The plugin's own HTTP endpoints stay
    // blocked by the before hook; Settings manages keys through auth.api.
    apiKey({
      defaultPrefix: 'envelove_',
      requireName: true,
      // The prefix plus 4 characters, so Settings can tell keys apart.
      startingCharactersConfig: { charactersLength: 13 },
      rateLimit: {
        enabled: apiRateLimit !== null,
        timeWindow: hour,
        maxRequests: apiRateLimit ?? undefined,
      },
    }),
    tanstackStartCookies(),
  ],
})
