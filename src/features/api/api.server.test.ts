import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'

import { eq } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'

process.env.DATABASE_URL = ':memory:'
process.env.BETTER_AUTH_URL = 'http://localhost:3000'
process.env.BETTER_AUTH_SECRET = randomBytes(32).toString('hex')
process.env.AUTH_ALLOWED_EMAILS = 'lee@example.test, sam@example.test'
process.env.API_RATE_LIMIT_PER_HOUR = '20'

const { db } = await import('#/db')
migrate(db, { migrationsFolder: './drizzle' })
const { accounts, apikey, transactions, user } = await import('#/db/schema')
const { auth } = await import('#/lib/auth')
const { insertPlan } = await import('#/features/plans/plans.server')

type Handler = (args: {
  request: Request
  params: Record<string, string>
}) => Promise<Response>
async function handlers(path: string) {
  const { Route } = (await import(path)) as {
    Route: { options: { server: { handlers: Record<string, Handler> } } }
  }
  return Route.options.server.handlers
}
const userRoute = await handlers('#/routes/api/v1/user')
const accountsRoute = await handlers('#/routes/api/v1/plans/$planId/accounts')
const listRoute = await handlers(
  '#/routes/api/v1/plans/$planId/transactions/index',
)
const itemRoute = await handlers(
  '#/routes/api/v1/plans/$planId/transactions/$transactionId',
)

const now = new Date('2026-08-01T00:00:00.000Z')
for (const [id, email] of [
  ['lee', 'lee@example.test'],
  ['sam', 'sam@example.test'],
])
  db.insert(user)
    .values({ id, name: id, email, createdAt: now, updatedAt: now })
    .run()
const plan = insertPlan({ ownerId: 'lee', name: 'Lee', countryCode: 'US' }).id
const samPlan = insertPlan({
  ownerId: 'sam',
  name: 'Sam',
  countryCode: 'US',
}).id
db.insert(accounts)
  .values([
    { id: 'checking', planId: plan, name: 'Checking', type: 'checking' },
    { id: 'cash', planId: plan, name: 'Cash', type: 'cash' },
    { id: 'sam-checking', planId: samPlan, name: 'Sam', type: 'checking' },
  ])
  .run()

async function newKey(userId = 'lee') {
  const { key } = await auth.api.createApiKey({
    body: { name: 'test', userId },
  })
  return key
}

async function call(
  route: Record<string, Handler>,
  method: string,
  params: Record<string, string>,
  { key, body, query = '' }: { key?: string; body?: unknown; query?: string },
) {
  const headers = new Headers()
  if (key) headers.set('authorization', `Bearer ${key}`)
  const request = new Request(`http://localhost:3000/api/v1/x${query}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const response = await (route[method] ?? route.ANY)({ request, params })
  return {
    status: response.status,
    headers: response.headers,
    json: await response.json(),
  }
}

const countIn = (accountId: string) =>
  db
    .select()
    .from(transactions)
    .where(eq(transactions.accountId, accountId))
    .all().length

test('a key acts as its owner, and stops working when revoked or when the owner leaves the allow list', async () => {
  assert.equal(
    (await call(userRoute, 'GET', {}, {})).json.error.code,
    'unauthorized',
  )
  const key = await newKey()
  const ok = await call(userRoute, 'GET', {}, { key })
  assert.equal(ok.status, 200)
  assert.equal(ok.json.data.user.email, 'lee@example.test')

  const allowed = process.env.AUTH_ALLOWED_EMAILS
  const status = async (k: string) =>
    (await call(userRoute, 'GET', {}, { key: k })).status

  // Used while its owner is off the list, the key is deleted, so adding the
  // address back doesn't revive it.
  process.env.AUTH_ALLOWED_EMAILS = 'sam@example.test'
  assert.equal(await status(key), 401)
  process.env.AUTH_ALLOWED_EMAILS = allowed
  assert.equal(await status(key), 401)

  // The restart sweep deletes keys that were never used while removed.
  const { default: applyAllowlist } =
    await import('#/lib/auth-allowlist.server')
  const unused = await newKey()
  const samKey = await newKey('sam')
  process.env.AUTH_ALLOWED_EMAILS = 'sam@example.test'
  applyAllowlist()
  process.env.AUTH_ALLOWED_EMAILS = allowed
  assert.equal(await status(unused), 401)
  assert.equal(await status(samKey), 200)

  const later = await newKey()
  assert.equal(await status(later), 200)
  db.delete(apikey).where(eq(apikey.referenceId, 'lee')).run()
  const revoked = await call(userRoute, 'GET', {}, { key: later })
  assert.equal(revoked.status, 401)
  assert.equal(revoked.json.error.code, 'invalid_api_key')
})

test("another user's plan, account, and transactions look like they don't exist", async () => {
  const key = await newKey()
  const samTx = db
    .insert(transactions)
    .values({ accountId: 'sam-checking', date: '2026-08-01', amount: -1_000 })
    .returning()
    .get()

  for (const response of [
    await call(accountsRoute, 'GET', { planId: samPlan }, { key }),
    await call(listRoute, 'GET', { planId: samPlan }, { key }),
    await call(
      itemRoute,
      'DELETE',
      { planId: plan, transactionId: samTx.id },
      { key },
    ),
    await call(
      listRoute,
      'POST',
      { planId: plan },
      {
        key,
        body: {
          transaction: {
            account_id: 'sam-checking',
            date: '2026-08-01',
            amount: -1_000,
          },
        },
      },
    ),
  ])
    assert.equal(response.status, 404)
  assert.equal(countIn('sam-checking'), 1)
})

test('resending an import skips what each account already has, and a bad batch saves nothing', async () => {
  const key = await newKey()
  const batch = {
    transactions: [
      {
        account_id: 'checking',
        date: '2026-08-02',
        amount: -45_120,
        payee_name: 'Market',
        import_id: 'bank-1',
      },
      {
        account_id: 'checking',
        date: '2026-08-03',
        amount: -3_000,
        payee_name: 'market',
        import_id: 'bank-2',
      },
    ],
  }
  const first = await call(
    listRoute,
    'POST',
    { planId: plan },
    { key, body: batch },
  )
  assert.equal(first.status, 201)
  assert.equal(first.json.data.transactions.length, 2)
  // A payee name finds the payee made by the first item.
  assert.equal(
    first.json.data.transactions[0].payee_id,
    first.json.data.transactions[1].payee_id,
  )

  const before = countIn('checking')
  const again = await call(
    listRoute,
    'POST',
    { planId: plan },
    {
      key,
      body: {
        transactions: [
          ...batch.transactions,
          {
            account_id: 'cash',
            date: '2026-08-02',
            amount: -45_120,
            import_id: 'bank-1',
          },
        ],
      },
    },
  )
  assert.equal(again.status, 201)
  assert.deepEqual(again.json.data.duplicate_import_ids, ['bank-1', 'bank-2'])
  assert.equal(again.json.data.transactions[0].account_id, 'cash')
  assert.equal(countIn('checking'), before)

  const bad = await call(
    listRoute,
    'POST',
    { planId: plan },
    {
      key,
      body: {
        transactions: [
          {
            account_id: 'checking',
            date: '2026-08-04',
            amount: -500,
            import_id: 'bank-3',
          },
          {
            account_id: 'checking',
            date: '2026-08-04',
            amount: -5,
            import_id: 'bank-4',
          },
        ],
      },
    },
  )
  assert.equal(bad.status, 400)
  assert.equal(bad.json.error.code, 'invalid_amount')
  assert.equal(countIn('checking'), before)
})

test('paging returns every matching transaction once, oldest first', async () => {
  const key = await newKey()
  db.insert(transactions)
    .values(
      [
        '2026-07-03',
        '2026-07-01',
        '2026-07-02',
        '2026-07-02',
        '2026-07-01',
      ].map((date) => ({ accountId: 'cash', date, amount: -10 })),
    )
    .run()
  const seen: string[] = []
  const dates: string[] = []
  let cursor: string | null = null
  do {
    const query = `?account_id=cash&since_date=2026-07-01&limit=2${cursor ? `&cursor=${cursor}` : ''}`
    const page = await call(listRoute, 'GET', { planId: plan }, { key, query })
    assert.equal(page.status, 200)
    for (const row of page.json.data.transactions) {
      if (row.date < '2026-08-01') {
        seen.push(row.id)
        dates.push(row.date)
      }
    }
    cursor = page.json.data.next_cursor
  } while (cursor)
  assert.equal(seen.length, 5)
  assert.equal(new Set(seen).size, 5)
  assert.deepEqual(dates, [...dates].sort())
})

test('an edit keeps the fields it leaves out, and reconciled history needs the app', async () => {
  const key = await newKey()
  const created = await call(
    listRoute,
    'POST',
    { planId: plan },
    {
      key,
      body: {
        transaction: {
          account_id: 'cash',
          date: '2026-08-05',
          amount: -2_500,
          payee_name: 'Cafe',
          memo: 'lunch',
          import_id: 'bank-9',
        },
      },
    },
  )
  const id: string = created.json.data.transactions[0].id
  const edited = await call(
    itemRoute,
    'PATCH',
    { planId: plan, transactionId: id },
    { key, body: { memo: 'dinner' } },
  )
  assert.equal(edited.status, 200)
  assert.equal(edited.json.data.transaction.memo, 'dinner')
  assert.equal(edited.json.data.transaction.amount, -2_500)
  assert.equal(edited.json.data.transaction.payee_name, 'Cafe')
  assert.equal(edited.json.data.transaction.import_id, 'bank-9')

  db.update(transactions)
    .set({ cleared: true, reconciled: true })
    .where(eq(transactions.id, id))
    .run()
  const params = { planId: plan, transactionId: id }
  for (const body of [{ amount: -3_000 }, { cleared: false }]) {
    const refused = await call(itemRoute, 'PATCH', params, { key, body })
    assert.equal(refused.status, 409)
    assert.equal(refused.json.error.code, 'reconciled')
  }
  assert.equal((await call(itemRoute, 'DELETE', params, { key })).status, 409)
  assert.equal(
    (await call(itemRoute, 'PATCH', params, { key, body: { memo: 'ok' } }))
      .status,
    200,
  )

  const row = db
    .select()
    .from(transactions)
    .where(eq(transactions.id, id))
    .get()
  assert.ok(row)
  assert.equal(row.amount, -2_500)
  assert.equal(row.cleared, true)
})

test('API_RATE_LIMIT_PER_HOUR caps each key separately', async () => {
  const busy = await newKey()
  for (let i = 0; i < 20; i++)
    assert.equal((await call(userRoute, 'GET', {}, { key: busy })).status, 200)
  const limited = await call(userRoute, 'GET', {}, { key: busy })
  assert.equal(limited.status, 429)
  assert.equal(limited.json.error.code, 'rate_limited')
  assert.ok(Number(limited.headers.get('retry-after')) > 0)
  assert.equal(
    (await call(userRoute, 'GET', {}, { key: await newKey() })).status,
    200,
  )
})
