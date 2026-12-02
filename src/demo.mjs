import { addDays, dayInZone, nextMonth, plans } from '../lib/calendar.mjs'

export function demoWorkspace() {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const today = dayInZone(new Date(), timezone)
  const names = ['Sarah Mitchell', 'James Carter', 'Aisha Khan', 'Marcus Reed', 'Olivia Bennett', 'Ethan Park', 'Maya Patel', 'Noah Brooks', 'Emma Walker', 'Gabriel Torres', 'Chloe Rivera', 'Leo Morgan', 'Jade Wilson', 'Sofia Martinez', 'Amir Shah', 'Zoe Adams', 'Nina Chen', 'Sam Taylor', 'Isabel Cruz', 'Daniel Kim', 'Avery Scott', 'Layla Ahmed', 'Liam Nelson', 'Nora Blake']
  const feesInRupees = [6500, 4500, 7500, 4500, 3500, 7500, 6500, 5500, 8500, 5500, 4500, 7500, 5500, 7500, 4500, 5500, 6500, 5500, 3500, 7500, 4500, 7500, 4500, 6500]
  const sampleTime = (day, hour, minute = '00') => `${day}T${String(hour).padStart(2, '0')}:${minute}:00Z`
  const members = names.map((name, index) => ({
    id: `sample-${index}`, name, phone: '', whatsappOptIn: index < 5, fee: feesInRupees[index] * 100,
    plan: plans[[1, 0, 1, 0, 2, 1][index % 6]], joinedAt: sampleTime(addDays(today, -39 - index * 2), 10),
    dueOn: index < 5 ? addDays(today, [-5, -3, -2, -1, -1][index]) : index < 8 ? addDays(today, index - 4) : addDays(today, 9 + index % 17),
  }))
  const counts = [18, 17, 12, 21, 15, 19, 11, 13, 17, 8, 17, 12, 20, 14]
  const checkIns = counts.flatMap((count, offset) => {
    const day = addDays(today, -offset)
    return Array.from({ length: count }, (_, index) => ({
      memberId: members[(index + offset + 4) % members.length].id, day, time: sampleTime(day, 16 - Math.floor(index / 2), index % 2 ? '15' : '45'),
    }))
  })
  const payments = members.slice(5).map((member, index) => ({
    id: `sample-payment-${index}`, memberId: member.id, amount: member.fee,
    method: index % 3 === 0 ? 'Bank transfer' : index % 3 === 1 ? 'Card' : 'Cash',
    day: addDays(today, -Math.min(index, Number(today.slice(-2)) - 1)),
    time: sampleTime(addDays(today, -Math.min(index, Number(today.slice(-2)) - 1)), 15 - Math.floor(index / 3), '30'),
    nextDueOn: nextMonth(today),
  }))
  return { today, settings: { gymName: 'B4 Power', currency: 'PKR', timezone, paymentLink: '' }, members, checkIns, payments }
}
