export const DAY_MS = 86_400_000

export function dayInZone(date = new Date(), timeZone = 'UTC') {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date)
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type).value).join('-')
}

export const addDays = (day, days) => new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
export const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / DAY_MS

export function nextMonth(day) {
  const date = new Date(`${day}T12:00:00Z`)
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1, 12))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(date.getUTCDate(), lastDay))
  return target.toISOString().slice(0, 10)
}

export const currencies = ['PKR', 'USD', 'INR', 'AED', 'SAR', 'GBP', 'EUR', 'CAD', 'AUD', 'BDT', 'ZAR', 'SGD']

export function formatMoney(amount, currency, exact = false) {
  return new Intl.NumberFormat(currency === 'PKR' ? 'en-PK' : 'en-US', {
    style: 'currency', currency, minimumFractionDigits: exact ? 2 : 0, maximumFractionDigits: 2,
  }).format(amount / 100)
}

export const plans = ['Monthly', 'Premium', 'Student', 'Day Pass']
export const paymentMethods = ['Cash', 'Bank transfer', 'Card', 'Online', 'Other']

export function dueStatus(today, dueOn) {
  if (dueOn < today) return 'Overdue'
  if (dueOn <= addDays(today, 7)) return 'Due soon'
  return 'Up to date'
}
