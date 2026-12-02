import { boolean, date, index, integer, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core'

export const workspaces = pgTable('workspaces', {
  ownerId: text('owner_id').primaryKey(),
  gymName: text('gym_name').notNull().default('B4 Power'),
  currency: text('currency').notNull().default('PKR'),
  timezone: text('timezone').notNull().default('UTC'),
  paymentLink: text('payment_link').notNull().default(''),
})

export const members = pgTable('members', {
  id: uuid().primaryKey().defaultRandom(),
  ownerId: text('owner_id').notNull(),
  name: text().notNull(),
  phone: text().notNull().default(''),
  whatsappOptIn: boolean('whatsapp_opt_in').notNull().default(false),
  plan: text().notNull(),
  fee: integer().notNull(),
  dueOn: date('due_on').notNull(),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  archived: boolean().notNull().default(false),
}, (table) => [index('members_owner_idx').on(table.ownerId)])

export const checkIns = pgTable('check_ins', {
  memberId: uuid('member_id').notNull().references(() => members.id),
  ownerId: text('owner_id').notNull(),
  day: date().notNull(),
  time: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.memberId, table.day] }),
  index('check_ins_owner_day_idx').on(table.ownerId, table.day),
])

export const payments = pgTable('payments', {
  id: uuid().primaryKey().defaultRandom(),
  memberId: uuid('member_id').notNull().references(() => members.id),
  ownerId: text('owner_id').notNull(),
  amount: integer().notNull(),
  method: text().notNull(),
  day: date().notNull(),
  periodDueOn: date('period_due_on').notNull(),
  nextDueOn: date('next_due_on').notNull(),
  time: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('payments_owner_day_idx').on(table.ownerId, table.day)])
