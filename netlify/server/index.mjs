import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { getCookie } from 'hono/cookie'
import { getUser } from '@netlify/identity'
import { and, desc, eq, gte } from 'drizzle-orm'
import { database } from '../../db/index.ts'
import { checkIns, members, payments, workspaces } from '../../db/schema.ts'
import { addDays, currencies, dayInZone, nextMonth, paymentMethods, plans } from '../../lib/calendar.mjs'

const app = new Hono()
const defaults = { gymName: 'B4 Power', currency: 'PKR', timezone: 'UTC', paymentLink: '' }
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i

class InvalidInput extends Error {}

async function readInput(context) {
  const input = await context.req.json()
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new InvalidInput('Invalid request data.')
  return input
}

function validDay(value) {
  return typeof value === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && addDays(value, 0) === value
}

function readMember(input) {
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const phone = typeof input.phone === 'string' ? input.phone.trim().replace(/[\s()-]/g, '') : ''
  const fee = Number(input.fee)
  if (!name || name.length > 80) throw new InvalidInput('Enter a member name (up to 80 characters).')
  if (phone && !/^\+[1-9]\d{7,14}$/.test(phone)) throw new InvalidInput('Use a WhatsApp number with its country code, starting with +.')
  if (input.whatsappOptIn === true && !phone) throw new InvalidInput('Enter a WhatsApp number to enable reminders.')
  if (!plans.includes(input.plan)) throw new InvalidInput('Choose a valid membership plan.')
  if (!Number.isSafeInteger(fee) || fee < 1 || fee > 100_000_000) throw new InvalidInput('Enter a fee between 0.01 and 1,000,000.')
  if (!validDay(input.dueOn)) throw new InvalidInput('Choose a valid fee due date.')
  return { name, phone, fee, plan: input.plan, dueOn: input.dueOn, whatsappOptIn: input.whatsappOptIn === true }
}

async function identify(context) {
  const user = await getUser()
  if (user?.id) return user.id
  const jwt = getCookie(context, 'nf_jwt')
  if (!jwt || jwt.length > 8192) return null
  try {
    const endpoint = new URL('/.netlify/identity/user', process.env.URL ?? 'https://gym-management-app-260462.netlify.app')
    if (endpoint.protocol === 'http:' && endpoint.hostname.endsWith('.netlify.app')) endpoint.protocol = 'https:'
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) return null
    const response = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${jwt}` },
      redirect: 'error',
      signal: AbortSignal.timeout(7000),
    })
    if (!response.ok) return null
    const profile = await response.json()
    return typeof profile.id === 'string' ? profile.id : null
  } catch {
    return null
  }
}

async function getSettings(db, ownerId) {
  const [settings] = await db.select({
    gymName: workspaces.gymName, currency: workspaces.currency, timezone: workspaces.timezone, paymentLink: workspaces.paymentLink,
  }).from(workspaces).where(eq(workspaces.ownerId, ownerId))
  return settings ?? defaults
}

const matchingMember = (ownerId, id) => and(eq(members.id, id), eq(members.ownerId, ownerId), eq(members.archived, false))

app.use('/api/*', bodyLimit({ maxSize: 16_384 }))
app.use('/api/*', async (context, next) => {
  context.header('Cache-Control', 'no-store')
  if (!['GET', 'HEAD'].includes(context.req.method)) {
    const origin = context.req.header('Origin')
    const requestOrigin = new URL(context.req.url).origin
    const allowedOrigins = [requestOrigin, process.env.URL, process.env.DEPLOY_PRIME_URL, process.env.DEPLOY_URL]
    if (context.req.header('X-Ironform-Request') !== 'dashboard' || (origin && !allowedOrigins.includes(origin))) {
      return context.json({ error: 'This request must come from B4 Power.' }, 403)
    }
  }
  const ownerId = await identify(context)
  if (!ownerId) return context.json({ error: 'Sign in to access your workspace.' }, 401)
  context.set('ownerId', ownerId)
  await next()
})

app.get('/api/workspace', async (context) => {
  const db = database()
  const ownerId = context.get('ownerId')
  const settings = await getSettings(db, ownerId)
  const today = dayInZone(new Date(), settings.timezone)
  const [people, visits, fees] = await Promise.all([
    db.select({ id: members.id, name: members.name, phone: members.phone, whatsappOptIn: members.whatsappOptIn, plan: members.plan, fee: members.fee, dueOn: members.dueOn, joinedAt: members.joinedAt, archived: members.archived })
      .from(members).where(eq(members.ownerId, ownerId)).orderBy(desc(members.joinedAt)),
    db.select({ memberId: checkIns.memberId, day: checkIns.day, time: checkIns.time }).from(checkIns)
      .where(and(eq(checkIns.ownerId, ownerId), gte(checkIns.day, addDays(today, -120)))).orderBy(desc(checkIns.time)),
    db.select({ id: payments.id, memberId: payments.memberId, amount: payments.amount, method: payments.method, day: payments.day, time: payments.time }).from(payments)
      .where(and(eq(payments.ownerId, ownerId), gte(payments.day, addDays(today, -120)))).orderBy(desc(payments.time)),
  ])
  return context.json({ settings, today, members: people, checkIns: visits, payments: fees })
})

app.post('/api/members', async (context) => {
  const input = readMember(await readInput(context))
  const db = database()
  const ownerId = context.get('ownerId')
  await db.transaction(async (transaction) => {
    await transaction.insert(workspaces).values({ ownerId }).onConflictDoNothing()
    await transaction.select({ ownerId: workspaces.ownerId }).from(workspaces).where(eq(workspaces.ownerId, ownerId)).for('update')
    await transaction.insert(members).values({ ...input, ownerId })
  })
  return context.json({ ok: true }, 201)
})

app.patch('/api/members/:id', async (context) => {
  const id = context.req.param('id')
  if (!uuid.test(id)) return context.json({ error: 'Member not found.' }, 404)
  const ownerId = context.get('ownerId')
  const input = await readInput(context)
  const update = input.archived === true ? { archived: true } : readMember(input)
  const [updated] = await database().update(members).set(update).where(matchingMember(ownerId, id)).returning({ id: members.id })
  return updated ? context.json({ ok: true }) : context.json({ error: 'Member not found.' }, 404)
})

app.post('/api/attendance', async (context) => {
  const { memberId, day } = await readInput(context)
  const ownerId = context.get('ownerId')
  const db = database()
  const settings = await getSettings(db, ownerId)
  const today = dayInZone(new Date(), settings.timezone)
  if (typeof memberId !== 'string' || !uuid.test(memberId)) throw new InvalidInput('Select a member.')
  if (!validDay(day) || day > today || day < addDays(today, -120)) throw new InvalidInput('Select a date in the last 120 days.')
  const [member] = await db.select({ id: members.id }).from(members).where(matchingMember(ownerId, memberId))
  if (!member) return context.json({ error: 'Member not found.' }, 404)
  const [visit] = await db.insert(checkIns).values({ memberId, ownerId, day }).onConflictDoNothing().returning({ memberId: checkIns.memberId })
  return visit ? context.json({ ok: true }) : context.json({ error: 'This member is already checked in for that date.' }, 409)
})

app.post('/api/payments', async (context) => {
  const { memberId, expectedDueOn, expectedFee, method } = await readInput(context)
  if (typeof memberId !== 'string' || !uuid.test(memberId) || !validDay(expectedDueOn) || !Number.isInteger(expectedFee) || !paymentMethods.includes(method)) throw new InvalidInput('Select a member and payment method.')
  const ownerId = context.get('ownerId')
  const db = database()
  const settings = await getSettings(db, ownerId)
  const today = dayInZone(new Date(), settings.timezone)
  const result = await db.transaction(async (transaction) => {
    const [member] = await transaction.select().from(members).where(matchingMember(ownerId, memberId)).for('update')
    if (!member) return 'missing'
    if (member.dueOn !== expectedDueOn || member.fee !== expectedFee) return 'changed'
    const start = expectedDueOn < today ? today : expectedDueOn
    const nextDueOn = member.plan === 'Day Pass' ? addDays(start, 1) : nextMonth(start)
    await transaction.update(members).set({ dueOn: nextDueOn }).where(matchingMember(ownerId, memberId))
    await transaction.insert(payments).values({ ownerId, memberId, amount: member.fee, method, day: today, periodDueOn: expectedDueOn, nextDueOn })
    return 'paid'
  })
  if (result === 'missing') return context.json({ error: 'Member not found.' }, 404)
  if (result === 'changed') return context.json({ error: 'The fee or due date changed. Refresh before recording another payment.' }, 409)
  return context.json({ ok: true })
})

app.put('/api/settings', async (context) => {
  const { gymName, currency, timezone, paymentLink } = await readInput(context)
  if (typeof gymName !== 'string' || !gymName.trim() || gymName.length > 80) throw new InvalidInput('Enter a gym name (up to 80 characters).')
  if (!currencies.includes(currency)) throw new InvalidInput('Choose a supported currency.')
  if (typeof timezone !== 'string' || timezone.length > 80) throw new InvalidInput('Enter a valid time zone.')
  try { dayInZone(new Date(), timezone) } catch { throw new InvalidInput('Enter a valid time zone, such as Asia/Karachi.') }
  if (typeof paymentLink !== 'string' || paymentLink.length > 500) throw new InvalidInput('Enter a valid HTTPS payment link.')
  if (paymentLink) {
    const parsed = URL.parse(paymentLink)
    if (!parsed || parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new InvalidInput('Enter a valid HTTPS payment link.')
  }
  const ownerId = context.get('ownerId')
  const db = database()
  await db.transaction(async (transaction) => {
    await transaction.insert(workspaces).values({ ownerId }).onConflictDoNothing()
    const [current] = await transaction.select().from(workspaces).where(eq(workspaces.ownerId, ownerId)).for('update')
    if (current.currency !== currency) {
      const [existing] = await transaction.select({ id: members.id }).from(members).where(eq(members.ownerId, ownerId)).limit(1)
      if (existing) throw new InvalidInput('Currency is locked once your first member is added.')
    }
    await transaction.update(workspaces).set({ gymName: gymName.trim(), currency, timezone, paymentLink }).where(eq(workspaces.ownerId, ownerId))
  })
  return context.json({ ok: true })
})

app.onError((error, context) => {
  if (error instanceof InvalidInput) return context.json({ error: error.message }, 400)
  if (error instanceof SyntaxError) return context.json({ error: 'Invalid request data.' }, 400)
  console.error('B4 Power API request failed:', context.req.method, error.name)
  return context.json({ error: 'Your workspace is temporarily unavailable. Try again.' }, 500)
})

export const config = { path: '/api/*' }
export default app
