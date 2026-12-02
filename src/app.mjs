import { acceptInvite, getUser, handleAuthCallback, login, logout, requestPasswordRecovery, signup, updateUser } from '@netlify/identity'
import { addDays, currencies, daysBetween, dueStatus, formatMoney, nextMonth, paymentMethods, plans } from '../lib/calendar.mjs'
import { demoWorkspace } from './demo.mjs'
import { icon } from './icons.mjs'

const navigation = [
  ['overview', 'Overview', 'grid'], ['members', 'Members', 'users'], ['attendance', 'Attendance', 'scan'],
  ['payments', 'Payments', 'wallet'], ['reminders', 'Reminders', 'bell'], ['settings', 'Settings', 'settings'],
]
const sidebar = document.querySelector('#sidebar')
const topbar = document.querySelector('#topbar')
const main = document.querySelector('#main-content')
const dialog = document.querySelector('#dialog')
const toast = document.querySelector('#toast')
const scrim = document.querySelector('#scrim')
const isAndroid = navigator.userAgent.includes('IronformAndroid')
const sample = demoWorkspace()
const state = { workspace: sample, user: null, view: 'overview', range: 7, date: sample.today, search: '', feeMode: 'due', error: '' }
let toastTimer

const escape = (value = '') => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const person = id => state.workspace.members.find(member => member.id === id)
const active = () => state.workspace.members.filter(member => !member.archived)
const formatDate = (day, options) => new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))
const shortDate = day => formatDate(day, { month: 'short', day: 'numeric' })
const time = value => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: state.workspace.settings.timezone }).format(new Date(value))
const money = (amount, exact = false) => formatMoney(amount, state.workspace.settings.currency, exact)
const initials = name => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
const avatar = (name, seed = 0) => `<span class="avatar tone-${seed % 5}">${escape(initials(name))}</span>`
const button = (label, action, symbol, variant = 'quiet', id = '') => `<button type="button" class="button ${variant}" data-action="${action}"${id ? ` data-id="${escape(id)}"` : ''}>${symbol ? icon(symbol, 16) : ''}${escape(label)}</button>`
const link = (label, route) => `<a class="text-link" href="#${route}">${escape(label)}${icon('arrow', 15)}</a>`
const option = (label, value, selected) => `<option value="${escape(value)}"${selected ? ' selected' : ''}>${escape(label)}</option>`
const statusPill = (status) => `<span class="pill ${status === 'Overdue' ? 'danger' : status === 'Due soon' ? 'warning' : 'good'}"><i></i>${escape(status)}</span>`

function title(kicker, heading, description, actions = '') {
  return `<div class="page-title"><div><div class="overline"><span></span>${escape(kicker)}</div><h1>${escape(heading)}</h1><p>${escape(description)}</p></div>${actions ? `<div class="title-actions">${actions}</div>` : ''}</div>`
}

function empty(titleText, description, action = '') {
  return `<div class="empty"><div class="empty-icon">${icon('inbox', 24)}</div><strong>${escape(titleText)}</strong><p>${escape(description)}</p>${action}</div>`
}

function shell() {
  const [route, label] = navigation.find(item => item[0] === state.view)
  const overdue = active().filter(member => member.dueOn < state.workspace.today).length
  const navItem = ([item, text, symbol]) => `<a href="#${item}" class="nav-item${route === item ? ' selected' : ''}"${route === item ? ' aria-current="page"' : ''}>${icon(symbol, 19)}<span>${text}</span>${item === 'reminders' && overdue ? `<span class="nav-count">${overdue}</span>` : ''}</a>`
  const displayName = state.user?.name || state.user?.email?.split('@')[0] || 'Coach'
  sidebar.innerHTML = `<a href="#overview" class="brand" aria-label="B4 Power overview"><span class="brand-mark">${icon('logo', 25)}</span><span><strong>B4 Power</strong><small>GYM OPERATIONS</small></span></a>
    <nav aria-label="Main navigation"><div class="nav-label">WORKSPACE</div>${navigation.slice(0, 4).map(navItem).join('')}<div class="nav-label operations">OPERATIONS</div>${navigation.slice(4).map(navItem).join('')}</nav>
    <div class="sidebar-bottom">
      ${isAndroid ? '' : `<a class="apk-link" href="/downloads/ironform.apk" download><span class="apk-icon">${icon('phone', 19)}</span><span><strong>Android App</strong><small>Download APK</small></span>${icon('download', 16)}</a>`}
      <button type="button" data-action="account" class="profile">${avatar(displayName, 1)}<span><strong>${escape(displayName)}</strong><small>${state.user ? 'Gym administrator' : 'Demo workspace'}</small></span>${icon('down', 15)}</button>
    </div>`
  topbar.innerHTML = `<div class="breadcrumbs"><button type="button" class="icon-button mobile-menu" data-action="menu" aria-label="Open navigation" aria-expanded="${document.body.classList.contains('nav-open')}">${icon('menu', 21)}</button>${icon('grid', 15)}<span>Workspace</span>${icon('chevron', 13)}<strong>${label}</strong></div>
    <div class="top-actions"><span class="today">${icon('calendar', 16)}${formatDate(state.workspace.today, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span><span class="top-divider"></span>${button(state.user ? 'Account' : 'Sign in', 'account', state.user ? 'user' : 'lock', 'top-signin')}</div>`
}

function statCard(label, value, foot, symbol, theme, route) {
  return `<a class="stat-card" href="#${route}"><span class="stat-top"><span class="metric-icon ${theme}">${icon(symbol, 19)}</span>${icon('upRight', 15)}</span><span class="stat-name">${label}</span><strong>${value}</strong><small>${foot}</small></a>`
}

function attendanceChart() {
  const { today, checkIns } = state.workspace
  const days = Array.from({ length: state.range }, (_, index) => addDays(today, index - state.range + 1))
  const counts = days.map(day => checkIns.filter(visit => visit.day === day).length)
  const max = Math.max(8, Math.ceil(Math.max(...counts) / 4) * 4)
  const total = counts.reduce((sum, count) => sum + count, 0)
  return `<section class="panel chart-panel" aria-labelledby="chart-title"><div class="panel-head"><div><h2 id="chart-title">Attendance trends</h2><p>Daily check-ins at your gym</p></div><select id="chart-range" class="compact-select" aria-label="Chart date range">${option('Last 7 days', 7, state.range === 7)}${option('Last 14 days', 14, state.range === 14)}</select></div>
    <div class="chart-summary"><strong>${total}</strong><span>total check-ins</span></div><div class="plot-wrap"><div class="plot-y">${[4, 3, 2, 1, 0].map(level => `<span>${max * level / 4}</span>`).join('')}</div>
    <div class="plot${state.range > 7 ? ' extended' : ''}" style="--columns:${days.length}">${days.map((day, index) => `<div class="chart-slot"><div class="bar-cell"><div class="bar${day === today ? ' is-today' : ''}" style="--height:${counts[index] / max * 100}%" title="${shortDate(day)}: ${counts[index]} check-ins" aria-label="${shortDate(day)}: ${counts[index]} check-ins"></div></div><span>${formatDate(day, { weekday: state.range === 7 ? 'short' : 'narrow' })}</span></div>`).join('')}</div></div></section>`
}

function dueMembers() {
  return active().filter(member => dueStatus(state.workspace.today, member.dueOn) !== 'Up to date').sort((first, second) => first.dueOn.localeCompare(second.dueOn))
}

function reminderAction(member, labeled = false) {
  if (!member.whatsappOptIn && !labeled) return '<span class="no-consent" title="WhatsApp consent required">—</span>'
  return `<button type="button" class="${labeled ? 'button quiet' : 'wa-button'}" data-action="remind" data-id="${escape(member.id)}" aria-label="WhatsApp reminder for ${escape(member.name)}">${icon('whatsapp', labeled ? 17 : 19)}${labeled ? ' WhatsApp' : ''}</button>`
}

function remindersPreview() {
  const due = dueMembers()
  return `<section class="panel reminder-panel"><div class="panel-head"><div><h2>Fee reminders</h2><p>Follow up on outstanding dues</p></div><span class="count-badge">${due.length} pending</span></div>
    ${due.length ? `<div class="reminder-list">${due.slice(0, 3).map((member, index) => `<div class="reminder-row">${avatar(member.name, index)}<div class="reminder-person"><strong>${escape(member.name)}</strong><small>${member.dueOn < state.workspace.today ? `${daysBetween(member.dueOn, state.workspace.today)}d overdue` : `Due ${shortDate(member.dueOn)}`}</small></div><strong class="reminder-amount">${money(member.fee)}</strong>${reminderAction(member)}</div>`).join('')}</div>` : empty('You’re all caught up', 'Upcoming and overdue membership fees appear here.')}
    <div class="panel-footer">${link('View all reminders', 'reminders')}</div></section>`
}

function recentActivity() {
  const { checkIns, payments, members, today } = state.workspace
  const events = [
    ...checkIns.map(record => ({ ...record, icon: 'scan', verb: 'checked in', theme: 'lime', label: 'Attendance' })),
    ...payments.map(record => ({ ...record, icon: 'wallet', verb: `paid ${money(record.amount)}`, theme: 'mint', label: 'Payment' })),
    ...members.map(member => ({ memberId: member.id, time: member.joinedAt, day: '', icon: 'users', verb: 'joined the gym', theme: 'violet', label: 'New member' })),
  ].sort((first, second) => Date.parse(second.time) - Date.parse(first.time)).slice(0, 5)
  return `<section class="panel activity-panel"><div class="panel-head"><div><h2>Recent activity</h2><p>Latest updates across your workspace</p></div><span class="activity-decoration">${icon('activity', 19)}</span></div>
    ${events.length ? `<div class="activity-list">${events.map(event => `<div class="activity-row"><span class="metric-icon ${event.theme}">${icon(event.icon, 17)}</span><span class="event-text"><strong>${escape(person(event.memberId)?.name ?? 'Member')}</strong> ${escape(event.verb)}</span><span class="event-type">${event.label}</span><span class="event-time">${event.day && event.day !== today ? shortDate(event.day) : time(event.time)}</span></div>`).join('')}</div>` : empty('No activity yet', 'Check-ins, payments, and new members will be listed here.')}</section>`
}

function overview() {
  const { today, checkIns, payments } = state.workspace
  const monthly = payments.filter(record => record.day.slice(0, 7) === today.slice(0, 7)).reduce((sum, record) => sum + record.amount, 0)
  const overdue = dueMembers().filter(member => member.dueOn < today)
  return `${title('COMMAND CENTER', 'Overview', 'A real-time look at your gym’s day-to-day.', button('Add member', 'member', 'plus', 'primary'))}
    <section class="hero" aria-label="B4 Power training floor"><img class="hero-image" src="/.netlify/images?url=/img/training-floor.webp&amp;w=1500&amp;fm=webp&amp;q=84" alt="" fetchpriority="high"><div class="hero-shade"></div><div class="hero-lines" aria-hidden="true"></div>
      <div class="hero-content"><span class="hero-tag"><i></i> THE TRAINING FLOOR</span><h2>BUILT FOR<br>THE DAILY GRIND<span>.</span></h2><p>Less admin. More time on the floor.</p>${button('Quick check-in', 'checkin', 'scan', 'hero-button')}</div><span class="hero-index" aria-hidden="true">B4 POWER / 01</span></section>
    <div class="stats-grid">
      ${statCard('Active members', active().length, 'Current member roster', 'users', 'violet', 'members')}
      ${statCard('Today’s check-ins', checkIns.filter(visit => visit.day === today).length, 'Visits logged today', 'scan', 'lime', 'attendance')}
      ${statCard('Fees collected', money(monthly), 'This calendar month', 'wallet', 'mint', 'payments')}
      ${statCard('Overdue fees', overdue.length, `${money(overdue.reduce((sum, member) => sum + member.fee, 0))} outstanding`, 'clock', 'peach', 'reminders')}
    </div><div class="overview-grid">${attendanceChart()}${remindersPreview()}</div>${recentActivity()}`
}

function membersTable() {
  const people = active().filter(member => `${member.name} ${member.phone} ${member.plan}`.toLowerCase().includes(state.search.toLowerCase()))
  if (!people.length) return empty(state.search ? 'No matching members' : 'Your roster starts here', state.search ? 'Try a different name, number or plan.' : 'Add a member to start tracking attendance and dues.', state.search ? '' : button('Add member', 'member', 'plus', 'primary'))
  return `<div class="table-scroll"><table><thead><tr><th>Name</th><th>Plan</th><th>Fee</th><th>Next due</th><th>Status</th><th><span class="visually-hidden">Actions</span></th></tr></thead><tbody>${people.map((member, index) => `<tr><td><div class="table-person">${avatar(member.name, index)}<span><strong>${escape(member.name)}</strong><small>${escape(member.phone || 'No WhatsApp number')}</small></span></div></td><td>${escape(member.plan)}</td><td>${money(member.fee)}</td><td>${shortDate(member.dueOn)}</td><td>${statusPill(dueStatus(state.workspace.today, member.dueOn))}</td><td class="table-action">${button('Edit', 'member', 'edit', 'quiet small', member.id)}</td></tr>`).join('')}</tbody></table></div>`
}

function membersPage() {
  return `${title('WORKSPACE / 01', 'Members', 'Keep your roster, contact details and membership plans in order.', button('Add member', 'member', 'plus', 'primary'))}<section class="panel"><div class="panel-head"><div><h2>Member roster</h2><p>${active().length} active ${active().length === 1 ? 'member' : 'members'}</p></div><label class="search-field">${icon('search', 17)}<input type="search" id="member-search" value="${escape(state.search)}" placeholder="Search members" aria-label="Search members"></label></div><div id="member-results">${membersTable()}</div></section>`
}

function attendancePage() {
  const visits = state.workspace.checkIns.filter(visit => visit.day === state.date)
  return `${title('WORKSPACE / 02', 'Attendance', 'Log member arrivals and track daily gym visits.', button('Log check-in', 'checkin', 'scan', 'primary'))}<section class="panel"><div class="panel-head"><div><h2>Check-in log</h2><p>${visits.length} ${visits.length === 1 ? 'visit' : 'visits'} · ${shortDate(state.date)}</p></div><input class="compact-select" id="attendance-date" type="date" value="${state.date}" min="${addDays(state.workspace.today, -120)}" max="${state.workspace.today}" aria-label="Attendance date"></div>
    ${visits.length ? `<div class="table-scroll"><table><thead><tr><th>Member</th><th>Plan</th><th>${state.date === state.workspace.today ? 'Logged at' : 'Date'}</th><th>Status</th></tr></thead><tbody>${visits.map((visit, index) => { const member = person(visit.memberId); return `<tr><td><div class="table-person">${avatar(member?.name ?? 'Member', index)}<strong>${escape(member?.name ?? 'Member')}</strong></div></td><td>${escape(member?.plan ?? '—')}</td><td>${state.date === state.workspace.today ? time(visit.time) : shortDate(visit.day)}</td><td>${statusPill('Checked in')}</td></tr>` }).join('')}</tbody></table></div>` : empty('No check-ins for this day', 'Choose a different date or log an arrival.', button('Log check-in', 'checkin', 'scan', 'primary'))}</section>`
}

function paymentsPage() {
  const { payments, today } = state.workspace
  const ledger = state.feeMode === 'history'
  const people = [...active()].sort((first, second) => first.dueOn.localeCompare(second.dueOn))
  return `${title('WORKSPACE / 03', 'Payments', 'Track fees and automatically advance renewals when you record a payment.', button('Record payment', 'pay', 'plus', 'primary'))}
    <section class="panel"><div class="panel-head"><div><h2>Membership fees</h2><p>${ledger ? 'Recent payment receipts' : 'Current membership balances and due dates'}</p></div><div class="segment" aria-label="Payment views"><button type="button" data-action="fee-due" aria-pressed="${!ledger}">Fee schedule</button><button type="button" data-action="fee-history" aria-pressed="${ledger}">Payment history</button></div></div>
    ${ledger ? payments.length ? `<div class="table-scroll"><table><thead><tr><th>Member</th><th>Amount</th><th>Method</th><th>Date</th></tr></thead><tbody>${payments.map((record, index) => { const name = person(record.memberId)?.name ?? 'Member'; return `<tr><td><div class="table-person">${avatar(name, index)}<strong>${escape(name)}</strong></div></td><td>${money(record.amount, true)}</td><td>${escape(record.method)}</td><td>${shortDate(record.day)}</td></tr>` }).join('')}</tbody></table></div>` : empty('No payments recorded', 'Recorded payments appear in this ledger.') : people.length ? `<div class="table-scroll"><table><thead><tr><th>Member</th><th>Fee</th><th>Due date</th><th>Status</th><th><span class="visually-hidden">Actions</span></th></tr></thead><tbody>${people.map((member, index) => `<tr><td><div class="table-person">${avatar(member.name, index)}<strong>${escape(member.name)}</strong></div></td><td>${money(member.fee, true)}</td><td>${shortDate(member.dueOn)}</td><td>${statusPill(dueStatus(today, member.dueOn))}</td><td class="table-action">${button('Record payment', 'pay', 'plus', 'quiet small', member.id)}</td></tr>`).join('')}</tbody></table></div>` : empty('No fees to track yet', 'Add a member and set their membership fee.', button('Add member', 'member', 'plus', 'primary'))}</section>`
}

function remindersPage() {
  const people = dueMembers()
  return `${title('OPERATIONS / 01', 'Reminders', 'Follow up with members whose fees are due soon or overdue.')}
    <div class="notice">${icon('whatsapp', 22)}<div><strong>WhatsApp messages, with your approval</strong><p>B4 Power prepares the message for members who opted in. Review it, then tap Send in WhatsApp.</p></div></div>
    <section class="panel"><div class="panel-head"><div><h2>Fee follow-ups</h2><p>Due within 7 days or already overdue</p></div><span class="count-badge">${people.length} pending</span></div>
    ${people.length ? `<div class="table-scroll"><table><thead><tr><th>Member</th><th>Fee</th><th>Due date</th><th>Status</th><th><span class="visually-hidden">Actions</span></th></tr></thead><tbody>${people.map((member, index) => `<tr><td><div class="table-person">${avatar(member.name, index)}<strong>${escape(member.name)}</strong></div></td><td>${money(member.fee, true)}</td><td>${shortDate(member.dueOn)}</td><td>${statusPill(dueStatus(state.workspace.today, member.dueOn))}</td><td class="table-action">${reminderAction(member, true)}</td></tr>`).join('')}</tbody></table></div>` : empty('You’re all caught up', 'No fees are overdue or coming due in the next 7 days.')}</section>`
}

function field(label, name, type, value = '', extra = '') {
  return `<label class="field"><span>${label}</span><input type="${type}" name="${name}" value="${escape(value)}" ${extra}></label>`
}

function settingsPage() {
  const settings = state.workspace.settings
  return `${title('OPERATIONS / 02', 'Settings', 'Make B4 Power work the way your gym does.')}
    <div class="settings-grid"><section class="panel"><div class="panel-head"><div><h2>Gym workspace</h2><p>Details used for fees and WhatsApp messages</p></div></div>
    <form class="settings-form" data-form="settings">${field('Gym name', 'gymName', 'text', settings.gymName, 'required maxlength="80"')}
      <div class="form-grid"><label class="field"><span>Fee currency</span><select name="currency" ${state.user && state.workspace.members.length ? 'disabled' : ''}>${currencies.map(currency => option(currency, currency, currency === settings.currency)).join('')}</select><small>Choose this before adding your first member.</small></label>${field('Time zone', 'timezone', 'text', settings.timezone, 'required maxlength="80" list="timezones" placeholder="Asia/Karachi"')}<datalist id="timezones">${[...new Set([Intl.DateTimeFormat().resolvedOptions().timeZone, 'UTC', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Dubai', 'Asia/Riyadh', 'Europe/London', 'America/New_York', 'America/Chicago', 'America/Los_Angeles'])].map(zone => `<option value="${escape(zone)}"></option>`).join('')}</datalist></div>
      <label class="field"><span>Payment link <em>Optional</em></span><input type="url" name="paymentLink" value="${escape(settings.paymentLink)}" placeholder="https://" maxlength="500"><small>Included in WhatsApp reminders. Record confirmed payments in B4 Power to renew the membership.</small></label>
      <p class="form-error" role="alert" hidden></p><button class="button primary" type="submit">${icon('check', 16)} Save settings</button></form></section>
      <section class="panel install-panel"><div class="metric-icon peach">${icon('phone', 22)}</div><h2>B4 Power for Android</h2><p>Run this workspace from your Android phone. The app uses the same account and syncs with this website.</p>${isAndroid ? '<span class="pill good"><i></i> Running in the Android app</span>' : `<a class="button primary" href="/downloads/ironform.apk" download>${icon('download', 16)} Download APK</a><small>Android 6.0+ · Internet connection required</small>`}</section></div>`
}

const pages = { overview, members: membersPage, attendance: attendancePage, payments: paymentsPage, reminders: remindersPage, settings: settingsPage }

function render() {
  shell()
  main.innerHTML = state.error ? `<div class="notice error-banner">${icon('alert')}<div><strong>${escape(state.error)}</strong><p>Try reloading your workspace.</p></div>${button('Retry', 'retry', 'activity')}</div>${pages[state.view]()}` : pages[state.view]()
}

function route() {
  const target = location.hash.slice(1).split('?')[0]
  const next = Object.prototype.hasOwnProperty.call(pages, target) ? target : 'overview'
  if (state.view !== next) {
    state.view = next
    state.search = ''
    closeNav()
    window.scrollTo(0, 0)
    main.focus({ preventScroll: true })
  }
  render()
}

async function api(path, method = 'GET', data) {
  const response = await fetch(`/api/${path}`, {
    method,
    headers: { 'X-Ironform-Request': 'dashboard', ...(data ? { 'Content-Type': 'application/json' } : {}) },
    body: data ? JSON.stringify(data) : undefined,
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error ?? 'B4 Power could not complete this request. Try again.')
  return result
}

async function refresh() {
  const workspace = await api('workspace')
  const todaySelected = state.date === state.workspace.today
  state.workspace = workspace
  if (todaySelected || state.date > workspace.today) state.date = workspace.today
  state.error = ''
  render()
}

function notify(message) {
  toast.innerHTML = `${icon('check', 17)}<span>${escape(message)}</span>`
  toast.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.hidden = true }, 4500)
}

function showDialog(heading, description, html, symbol = 'plus') {
  dialog.innerHTML = `<div class="dialog-head"><div class="metric-icon peach">${icon(symbol, 21)}</div><button type="button" class="icon-button" data-action="close" aria-label="Close dialog">${icon('close')}</button></div><h2 id="dialog-title">${escape(heading)}</h2><p class="dialog-description">${escape(description)}</p>${html}`
  if (!dialog.open) dialog.showModal()
}

function dialogForm(type, content, label, id = '') {
  return `<form data-form="${type}"${id ? ` data-id="${escape(id)}"` : ''}>${content}<p class="form-error" role="alert" hidden></p><div class="form-actions">${button('Cancel', 'close')}<button class="button primary" type="submit">${escape(label)}</button></div></form>`
}

function authDialog(mode = 'signin', token = '') {
  if (state.user && mode === 'signin') {
    showDialog('Your account', state.user.email || 'You are signed in.', `<div class="form-actions">${button('Close', 'close')}${button('Sign out', 'signout', 'logout', 'primary')}</div>`, 'user')
    return
  }
  const signupMode = mode === 'signup'
  const recovery = mode === 'recover'
  const reset = mode === 'reset' || mode === 'invite'
  const heading = signupMode ? 'Create your workspace' : recovery ? 'Reset your password' : reset ? 'Set a new password' : 'Sign in to B4 Power'
  const description = signupMode ? 'Start a private workspace for your gym. Sample data is not copied.' : recovery ? 'We’ll send a password reset link to your email.' : reset ? 'Choose a new password for your account.' : 'Access your private gym workspace.'
  const content = `${signupMode ? field('Your name', 'name', 'text', '', 'required maxlength="80" autocomplete="name"') : ''}${reset ? '' : field('Email', 'email', 'email', '', 'required autocomplete="email"')}${recovery ? '' : field('Password', 'password', 'password', '', `required ${signupMode || reset ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"'}`)}${!signupMode && !recovery && !reset ? '<button class="inline-button" type="button" data-action="recover">Forgot password?</button>' : ''}${token ? `<input type="hidden" name="inviteToken" value="${escape(token)}">` : ''}`
  const footer = reset ? '' : `<div class="auth-switch">${signupMode || recovery ? 'Already have an account?' : 'New to B4 Power?'} <button class="inline-button" type="button" data-action="${signupMode || recovery ? 'account' : 'signup'}">${signupMode || recovery ? 'Sign in' : 'Create a workspace'}</button></div>`
  showDialog(heading, description, `${dialogForm(mode, content, signupMode ? 'Create account' : recovery ? 'Send reset link' : reset ? 'Save password' : 'Sign in')}${footer}`, 'lock')
}

function memberDialog(id) {
  const member = id ? person(id) : null
  const titleText = member ? 'Edit member' : 'Add a member'
  const { today, settings } = state.workspace
  const fields = `${field('Full name', 'name', 'text', member?.name, 'required maxlength="80" placeholder="e.g. Alex Morgan"')}${field('WhatsApp number', 'phone', 'tel', member?.phone, 'maxlength="24" placeholder="+92 300 0000000"')}
    <label class="checkbox"><input type="checkbox" name="whatsappOptIn" ${member?.whatsappOptIn ? 'checked' : ''}><span>Member agrees to receive WhatsApp fee reminders.</span></label>
    <div class="form-grid"><label class="field"><span>Plan</span><select name="plan">${plans.map(plan => option(plan, plan, plan === member?.plan)).join('')}</select></label>${field(`Fee (${settings.currency})`, 'fee', 'number', member ? (member.fee / 100).toFixed(2) : '', 'required min="0.01" max="1000000" step="0.01" placeholder="0.00"')}</div>
    ${field('Next fee due', 'dueOn', 'date', member?.dueOn ?? nextMonth(today), 'required')}`
  showDialog(titleText, 'Set the membership plan, fee, and next due date.', dialogForm('member', fields, member ? 'Save member' : 'Add member', id) + (member ? `<button type="button" class="inline-button archive-link" data-action="archive" data-id="${escape(id)}">Archive member</button>` : ''), 'users')
}

function transactionDialog(action, id) {
  const people = active()
  const isPayment = action === 'pay'
  const member = person(id) ?? people[0]
  if (!people.length) {
    showDialog('Add a member first', 'You need at least one member before you can log a check-in or payment.', `<div class="form-actions">${button('Cancel', 'close')}${button('Add member', 'member', 'plus', 'primary')}</div>`, 'users')
    return
  }
  const date = state.view === 'attendance' ? state.date : state.workspace.today
  const controls = `<label class="field"><span>Member</span><select name="memberId" id="transaction-member" required>${people.map(entry => option(entry.name, entry.id, entry.id === member.id)).join('')}</select></label>${isPayment ? `<label class="field"><span>Payment method</span><select name="method">${paymentMethods.map(method => option(method, method)).join('')}</select></label><div class="payment-summary" id="payment-summary">${paymentPreview(member)}</div>` : field('Attendance date', 'day', 'date', date, `required min="${addDays(state.workspace.today, -120)}" max="${state.workspace.today}"`)}`
  showDialog(isPayment ? 'Record a payment' : 'Log a check-in', isPayment ? 'Only record a payment after the member has paid.' : 'Record an arrival. Each member can check in once per day.', dialogForm(action, controls, isPayment ? 'Record payment' : 'Log check-in'), isPayment ? 'wallet' : 'scan')
}

function paymentPreview(member) {
  const start = member.dueOn < state.workspace.today ? state.workspace.today : member.dueOn
  return `<div><span>Amount received</span><strong>${money(member.fee, true)}</strong></div><div><span>New due date</span><strong>${shortDate(member.plan === 'Day Pass' ? addDays(start, 1) : nextMonth(start))}</strong></div>`
}

function remind(id) {
  const member = person(id)
  if (!member) return
  if (!member.whatsappOptIn) {
    showDialog('WhatsApp consent needed', 'Add a valid WhatsApp number and record the member’s consent before sending a reminder.', `<div class="form-actions">${button('Close', 'close')}${button('Edit member', 'member', 'edit', 'primary', id)}</div>`, 'whatsapp')
    return
  }
  const { settings, today } = state.workspace
  const when = member.dueOn < today ? `was due on ${shortDate(member.dueOn)}` : `is due on ${shortDate(member.dueOn)}`
  const message = `Hi ${member.name.split(' ')[0]}, a quick reminder from ${settings.gymName}: your membership fee of ${money(member.fee, true)} ${when}. ${settings.paymentLink ? `You can pay here: ${settings.paymentLink}\n` : ''}Please disregard this message if you’ve already paid. Thank you!`
  const href = `https://wa.me/${member.phone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`
  const send = state.user ? `<a class="button primary" href="${escape(href)}" ${isAndroid ? '' : 'target="_blank" rel="noopener noreferrer"'}>${icon('whatsapp', 17)} Open WhatsApp</a>` : button('Sign in to send', 'account', 'lock', 'primary')
  showDialog('WhatsApp reminder', state.user ? 'Review the message before opening WhatsApp.' : 'This is a preview for a sample member.', `<div class="message-preview">${escape(message)}</div><div class="form-actions">${button('Close', 'close')}${send}</div>`, 'whatsapp')
}

function closeNav() {
  document.body.classList.remove('nav-open')
  scrim.hidden = true
  topbar.querySelector('.mobile-menu')?.setAttribute('aria-expanded', 'false')
}

document.addEventListener('click', async event => {
  const target = event.target.closest('[data-action]')
  if (!target) {
    if (event.target.closest('.nav-item')) closeNav()
    return
  }
  const { action, id } = target.dataset
  if (action === 'close') dialog.close()
  if (action === 'menu') {
    if (document.body.classList.contains('nav-open')) closeNav()
    else { document.body.classList.add('nav-open'); scrim.hidden = false; target.setAttribute('aria-expanded', 'true') }
  }
  if (action === 'account') authDialog()
  if (action === 'signup' || action === 'recover') authDialog(action)
  if (action === 'member') memberDialog(id)
  if (action === 'checkin' || action === 'pay') transactionDialog(action, id)
  if (action === 'remind') remind(id)
  if (action === 'archive') showDialog('Archive this member?', 'They will leave the active roster. Attendance and payment history will remain.', dialogForm('archive', '', 'Archive member', id), 'alert')
  if (action === 'fee-due' || action === 'fee-history') { state.feeMode = action === 'fee-history' ? 'history' : 'due'; render() }
  if (action === 'retry') await refresh().catch(() => notify('The workspace is still unavailable.'))
  if (action === 'signout') {
    try {
      await logout()
      state.user = null
      state.workspace = sample
      state.date = sample.today
      state.error = ''
      dialog.close()
      route()
      notify('Signed out of your workspace.')
    } catch { notify('Could not sign out. Try again.') }
  }
})

scrim.addEventListener('click', closeNav)
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeNav() })
window.addEventListener('hashchange', route)

document.addEventListener('input', event => {
  if (event.target.id === 'member-search') {
    state.search = event.target.value
    document.querySelector('#member-results').innerHTML = membersTable()
  }
})

document.addEventListener('change', event => {
  const { id, value } = event.target
  if (id === 'chart-range') { state.range = Number(value); render() }
  if (id === 'attendance-date' && value && event.target.validity.valid) { state.date = value; render() }
  if (id === 'transaction-member' && dialog.querySelector('#payment-summary')) dialog.querySelector('#payment-summary').innerHTML = paymentPreview(person(value))
})

async function openLiveWorkspace(user) {
  state.user = user
  state.workspace = { ...sample, members: [], checkIns: [], payments: [] }
  render()
  try {
    await refresh()
  } catch (error) {
    state.error = error.message
    render()
  }
}

document.addEventListener('submit', async event => {
  const form = event.target.closest('[data-form]')
  if (!form) return
  event.preventDefault()
  const { form: type, id } = form.dataset
  const data = Object.fromEntries(new FormData(form))
  const submit = form.querySelector('[type="submit"]')
  const errorText = form.querySelector('.form-error')
  if (submit.disabled) return
  const authModes = ['signin', 'signup', 'recover', 'reset', 'invite']
  if (!state.user && !authModes.includes(type)) {
    authDialog('signup')
    notify('Create a private workspace to save changes.')
    return
  }
  submit.disabled = true
  errorText.hidden = true
  try {
    if (type === 'signin') {
      await openLiveWorkspace(await login(data.email, data.password))
      dialog.close()
      notify('Welcome back.')
    } else if (type === 'signup') {
      const user = await signup(data.email, data.password, { full_name: data.name })
      if (user.emailVerified) {
        await openLiveWorkspace(user)
        dialog.close()
      } else showDialog('Check your email', 'Open the confirmation email to activate your workspace, then sign in.', `<div class="form-actions">${button('Back to sign in', 'account', 'lock', 'primary')}</div>`, 'check')
    } else if (type === 'recover') {
      await requestPasswordRecovery(data.email)
      showDialog('Check your email', 'If the address is registered, a reset link is on its way.', `<div class="form-actions">${button('Back to sign in', 'account', 'lock', 'primary')}</div>`, 'check')
    } else if (type === 'reset' || type === 'invite') {
      const user = type === 'invite' ? await acceptInvite(data.inviteToken, data.password) : await updateUser({ password: data.password })
      await openLiveWorkspace(user)
      dialog.close()
      notify('Password saved.')
    } else {
      const updates = {
        member: () => api(id ? `members/${id}` : 'members', id ? 'PATCH' : 'POST', { ...data, fee: Math.round(Number(data.fee) * 100), whatsappOptIn: data.whatsappOptIn === 'on' }),
        archive: () => api(`members/${id}`, 'PATCH', { archived: true }),
        checkin: () => api('attendance', 'POST', data),
        pay: () => api('payments', 'POST', { ...data, expectedDueOn: person(data.memberId).dueOn, expectedFee: person(data.memberId).fee }),
        settings: () => api('settings', 'PUT', { ...data, currency: data.currency ?? state.workspace.settings.currency, paymentLink: data.paymentLink.trim() }),
      }
      await updates[type]()
      if (dialog.open) dialog.close()
      notify({ member: 'Member saved.', archive: 'Member archived.', checkin: 'Check-in logged.', pay: 'Payment recorded and due date updated.', settings: 'Workspace settings saved.' }[type])
      await refresh().catch(error => { state.error = error.message; render() })
    }
  } catch (error) {
    errorText.textContent = error.message || 'Something went wrong. Try again.'
    errorText.hidden = false
  } finally {
    submit.disabled = false
  }
})

async function start() {
  route()
  try {
    const callback = await handleAuthCallback()
    if (callback?.type === 'recovery') authDialog('reset')
    else if (callback?.type === 'invite') authDialog('invite', callback.token)
    else {
      const user = callback?.user ?? await getUser()
      if (user) await openLiveWorkspace(user)
    }
  } catch {
    if (/token=/.test(location.hash)) notify('This account link could not be opened. Request a new link.')
  }
}

main.addEventListener('error', event => {
  if (event.target.matches?.('.hero-image') && !event.target.dataset.fallback) {
    event.target.dataset.fallback = 'true'
    event.target.src = '/img/training-floor.webp'
  }
}, true)

void start()
