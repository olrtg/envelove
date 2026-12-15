// Dev-only fixtures for stress-testing the UI: a "Worst case" Plan filled with
// realistic extremes (names at the schema limits, unbreakable strings, huge
// and tiny amounts, a 1,200-row account) and an "Empty plan" with nothing in
// it. The dev data toggle switches between these and the "Seed plan".
import { format, subDays } from 'date-fns'
import { and, eq, inArray } from 'drizzle-orm'

import { getPayeeNameKey } from '#/features/payees/payee.schemas'
import type { AccountType } from '#/features/accounts/account.schemas'
import { createId } from '#/lib/id'

import { db } from './index.ts'
import {
  accounts,
  categories,
  categoryAssignments,
  categoryGroups,
  payees,
  plans,
  transactions,
  user,
} from './schema.ts'

const WORST_CASE_PLAN_NAME =
  'Aleksandra Wiśniewska-Kowalczyk’s Household & Freelance Budget (2026–2027)'
const EMPTY_PLAN_NAME = 'Empty plan'

const email = process.argv[2] ?? process.env.SEED_EMAIL
if (!email) {
  throw new Error('Usage: tsx src/db/seed-worst-case.ts <email>')
}

const today = new Date()
const toDate = (date: Date) => format(date, 'yyyy-MM-dd')
const month = format(today, 'yyyy-MM')
// Milliunits, like the rest of the app.
const money = (amount: number) => Math.round(amount * 100) * 10

// Account names are capped at 80 characters (account.schemas.ts).
const accountSeeds: Array<{
  key: string
  name: string
  type: AccountType
  balance: number
  closed?: boolean
}> = [
  {
    key: 'joint',
    name: 'Chase Sapphire Reserve® Joint Checking — Wiśniewska-Kowalczyk (…4821)',
    type: 'checking',
    balance: 12_345_678.9,
  },
  { key: 'jo', name: 'Jo', type: 'savings', balance: 0.01 },
  {
    key: 'german',
    name: 'Tagesgeldkontoeröffnungsbestätigungsunterlagen',
    type: 'savings',
    balance: 0,
  },
  { key: 'cjk', name: '招商银行储蓄卡', type: 'cash', balance: 88_888.88 },
  {
    key: 'card',
    name: 'American Express Platinum Business Card for Northwind Industries Holdings',
    type: 'credit_card',
    balance: -987_654.32,
  },
  { key: 'v', name: 'V', type: 'credit_card', balance: -0.01 },
  {
    key: 'mortgage',
    name: '30-Year Fixed Mortgage on 1428 Elm Street, Apartment 12B, Springfield',
    type: 'mortgage',
    balance: -1_234_567.89,
  },
  {
    key: 'rtl',
    name: 'حساب التوفير الخاص بنور الهدى',
    type: 'asset',
    balance: 4_200,
  },
  {
    key: 'closed',
    name: 'Old Wells Fargo Everyday Checking (closed after moving to Kraków)',
    type: 'checking',
    balance: 0,
    closed: true,
  },
]

// Category and group names are capped at 80 characters (category.schemas.ts).
const categoryGroupSeeds: Array<{
  name: string
  categories: Array<{ name: string; assigned?: number; hidden?: boolean }>
}> = [
  {
    name: 'Monthly Bills, Subscriptions, and Everything Else That Renews Automatically',
    categories: [
      {
        name: '🏠 Mortgage, Property Tax, Homeowners Insurance & HOA Fees for Elm Street',
        assigned: 4_850,
      },
      { name: '⚡', assigned: 120 },
      { name: 'Jo', assigned: 0.01 },
      {
        name: '👩🏽‍💻 Software Subscriptions (Figma, GitHub, Adobe CC, 1Password)',
        assigned: 312.47,
      },
      { name: 'Benachrichtigungseinstellungen', assigned: 0 },
      { name: 'نور الهدى — مصروفات المدرسة', assigned: 900 },
      { name: '<script>alert(1)</script> &amp; **bold**', assigned: 1 },
    ],
  },
  { name: 'J', categories: [{ name: '🦊', assigned: 9_999_999.99 }] },
  {
    name: 'Everyday',
    categories: [
      { name: '🛒 Groceries', assigned: 650 },
      { name: '🍽️ Dining Out', assigned: 0 },
      { name: '🧺 Household', assigned: 75, hidden: true },
    ],
  },
  { name: 'Empty Group With No Categories Yet', categories: [] },
]

// Payee names are capped at 100 characters (payee.schemas.ts).
const payeeNames = [
  'Starting Balance',
  'Bartholomew Fitzgerald — Northwind Industries Holdings International Ltd. (Q3 travel reimbursements)',
  'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
  'J',
  'Đặng Thị Ngọc Hân',
  'Seán O’Brien-Ó Súilleabháin',
  '王秀英',
  '<b>Not bold</b> &amp; Co.',
]

// Memos are capped at 200 characters (transaction.schemas.ts).
const memos = [
  null,
  'Split with Jo, Christopher Alexander Montgomery III, and María José de la Cruz y Fernández for the cabin weekend; remaining balance to be settled after Konstantin sends his share',
  'https://example.com/receipts/2026/q3/9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f?download=true',
  'x',
  null,
]

const existingUser = db
  .select()
  .from(user)
  .where(eq(user.email, email))
  .limit(1)
  .all()
  .at(0)
const ownerId = existingUser?.id ?? createId()

db.transaction(
  (tx) => {
    if (!existingUser) {
      tx.insert(user)
        .values({ id: ownerId, name: email, email, emailVerified: true })
        .run()
    }

    const previousPlanIds = tx
      .select({ id: plans.id })
      .from(plans)
      .where(
        and(
          eq(plans.ownerId, ownerId),
          inArray(plans.name, [WORST_CASE_PLAN_NAME, EMPTY_PLAN_NAME]),
        ),
      )
      .all()
      .map((plan) => plan.id)
    if (previousPlanIds.length > 0) {
      const previousAccountIds = tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(inArray(accounts.planId, previousPlanIds))
        .all()
        .map((account) => account.id)
      if (previousAccountIds.length > 0) {
        tx.delete(transactions)
          .where(inArray(transactions.accountId, previousAccountIds))
          .run()
      }
      tx.delete(plans).where(inArray(plans.id, previousPlanIds)).run()
    }

    const insertPlanWithInflow = (name: string) => {
      const planId = createId()
      tx.insert(plans)
        .values({
          id: planId,
          ownerId,
          name,
          countryCode: 'US',
          currencyCode: 'USD',
        })
        .run()
      const inflowGroupId = createId()
      tx.insert(categoryGroups)
        .values({
          id: inflowGroupId,
          planId,
          name: 'Inflow',
          kind: 'inflow',
          position: 0,
        })
        .run()
      const readyToAssignId = createId()
      tx.insert(categories)
        .values({
          id: readyToAssignId,
          categoryGroupId: inflowGroupId,
          name: 'Ready to Assign',
          kind: 'ready_to_assign',
          position: 0,
        })
        .run()
      return { planId, readyToAssignId }
    }

    insertPlanWithInflow(EMPTY_PLAN_NAME)
    const { planId, readyToAssignId } =
      insertPlanWithInflow(WORST_CASE_PLAN_NAME)

    const accountIds = new Map<string, string>()
    for (const [index, seed] of accountSeeds.entries()) {
      const id = createId()
      accountIds.set(seed.key, id)
      tx.insert(accounts)
        .values({
          id,
          planId,
          name: seed.name,
          type: seed.type,
          closed: seed.closed ?? false,
          createdAt: new Date(today.getTime() + index),
        })
        .run()
    }

    const categoryIds: Array<string> = []
    for (const [groupPosition, groupSeed] of categoryGroupSeeds.entries()) {
      const groupId = createId()
      tx.insert(categoryGroups)
        .values({
          id: groupId,
          planId,
          name: groupSeed.name,
          position: groupPosition + 1,
        })
        .run()
      for (const [position, seed] of groupSeed.categories.entries()) {
        const id = createId()
        categoryIds.push(id)
        tx.insert(categories)
          .values({
            id,
            categoryGroupId: groupId,
            name: seed.name,
            hidden: seed.hidden ?? false,
            position,
          })
          .run()
        if (seed.assigned !== undefined) {
          tx.insert(categoryAssignments)
            .values({ categoryId: id, month, amount: money(seed.assigned) })
            .run()
        }
      }
    }

    const paymentGroupId = createId()
    tx.insert(categoryGroups)
      .values({
        id: paymentGroupId,
        planId,
        name: 'Credit Card Payments',
        kind: 'credit_card_payments',
        position: categoryGroupSeeds.length + 1,
      })
      .run()
    tx.insert(categories)
      .values(
        accountSeeds
          .filter((seed) => seed.type === 'credit_card')
          .map((seed, position) => ({
            categoryGroupId: paymentGroupId,
            name: seed.name,
            kind: 'credit_payment' as const,
            creditAccountId: accountIds.get(seed.key),
            position,
          })),
      )
      .run()

    const payeeIds = payeeNames.map((name) => {
      const id = createId()
      tx.insert(payees)
        .values({ id, planId, name, nameKey: getPayeeNameKey(name) })
        .run()
      return id
    })

    const rows: Array<typeof transactions.$inferInsert> = accountSeeds
      .filter((seed) => seed.balance !== 0)
      .map((seed) => ({
        accountId: accountIds.get(seed.key)!,
        categoryId: ['checking', 'savings', 'cash'].includes(seed.type)
          ? readyToAssignId
          : null,
        payeeId: payeeIds[0],
        date: toDate(subDays(today, 400)),
        amount: money(seed.balance),
        startingBalance: true,
        cleared: true,
      }))

    // 1,200 rows in the joint checking account: the unpaginated-list case.
    const amounts = [-0.01, -12_345.67, -4.5, 2_150, -999_999.99, -38.12]
    for (let i = 0; i < 1_200; i++) {
      rows.push({
        accountId: accountIds.get(i % 7 === 0 ? 'card' : 'joint')!,
        categoryId: i % 11 === 0 ? null : categoryIds[i % categoryIds.length],
        payeeId: payeeIds[1 + (i % (payeeIds.length - 1))],
        date: toDate(subDays(today, Math.floor(i / 4) - 3)),
        memo: memos[i % memos.length],
        amount: money(amounts[i % amounts.length]),
        cleared: i % 3 !== 0,
      })
    }
    tx.insert(transactions).values(rows).run()

    console.log(
      `Seeded "${WORST_CASE_PLAN_NAME}" (${rows.length} transactions) and "${EMPTY_PLAN_NAME}" for ${email}.`,
    )
  },
  { behavior: 'immediate' },
)
