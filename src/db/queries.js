import { getDB, ALTRO_ID } from './db.js'
import { monthlyAmount, sumExpenses, todayLocale } from '../utils/formatters.js'

const uid = () => crypto.randomUUID()

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0)

// Next free order index (append to the end) for a store.
async function nextOrder(db, storeName) {
  const all = await db.getAll(storeName)
  return all.reduce((m, x) => Math.max(m, x.order ?? -1), -1) + 1
}

// Order for a row being saved: explicit > existing (edit keeps its place) > append (new).
async function resolveOrder(db, storeName, obj) {
  if (obj.order != null) return obj.order
  if (obj.id) {
    const existing = await db.get(storeName, obj.id)
    if (existing && existing.order != null) return existing.order
  }
  return nextOrder(db, storeName)
}

// Move an item up/down among its siblings, then renumber the store's `order` 0..n-1.
export async function moveItem(storeName, id, dir) {
  const db = await getDB()
  const all = (await db.getAll(storeName)).sort(byOrder)
  const i = all.findIndex((x) => x.id === id)
  if (i === -1) return
  const j = dir === 'up' ? i - 1 : i + 1
  if (j < 0 || j >= all.length) return
  ;[all[i], all[j]] = [all[j], all[i]]
  const tx = db.transaction(storeName, 'readwrite')
  all.forEach((item, idx) => tx.store.put({ ...item, order: idx }))
  await tx.done
}

// Month membership by string prefix — robust vs timezone parsing. date is 'YYYY-MM-DD'
// (or full ISO); both share the 'YYYY-MM' prefix.
function monthPrefix(year, month) {
  return `${year}-${String(month).padStart(2, '0')}`
}

// ── settings (key-value) ───────────────────────────────────────────────────────
export async function getSetting(key, fallback = undefined) {
  const row = await (await getDB()).get('settings', key)
  return row ? row.value : fallback
}

export async function setSetting(key, value) {
  await (await getDB()).put('settings', { key, value })
}

// ── incomes ────────────────────────────────────────────────────────────────────
export async function getIncomes() {
  return (await (await getDB()).getAll('incomes')).sort(byOrder)
}

export async function saveIncome(income) {
  const db = await getDB()
  const row = {
    id: income.id || uid(),
    name: income.name ?? '',
    amount: income.amount ?? 0, // cents
    active: income.active ?? true,
    intervalMonths: income.intervalMonths ?? 1, // cadence: 1=monthly … 12=yearly
    order: await resolveOrder(db, 'incomes', income),
  }
  await db.put('incomes', row)
  return row
}

export async function deleteIncome(id) {
  await (await getDB()).delete('incomes', id)
}

// ── categories ───────────────────────────────────────────────────────────────────
export async function getCategories() {
  return (await (await getDB()).getAll('categories')).sort(byOrder)
}

export async function getCategoriesMap() {
  const list = await getCategories()
  return Object.fromEntries(list.map((c) => [c.id, c]))
}

export async function saveCategory(cat) {
  const db = await getDB()
  const row = {
    id: cat.id || uid(),
    name: cat.name ?? '',
    icon: cat.icon ?? '📦',
    color: cat.color ?? '#64748b',
    order: await resolveOrder(db, 'categories', cat),
  }
  await db.put('categories', row)
  return row
}

// Delete a category and reassign its expenses and recurring costs to Altro, atomically.
// Altro is non-deletable. Month locks keep their frozen copy of the category.
export async function deleteCategory(id) {
  if (id === ALTRO_ID) throw new Error('La categoria "Altro" non può essere eliminata')
  const db = await getDB()
  const tx = db.transaction(['categories', 'expenses', 'recurring_templates'], 'readwrite')
  for (const name of ['expenses', 'recurring_templates']) {
    const store = tx.objectStore(name)
    for (const row of await store.getAll()) {
      if (row.categoryId === id) await store.put({ ...row, categoryId: ALTRO_ID })
    }
  }
  await tx.objectStore('categories').delete(id)
  await tx.done
}

// ── monthly overrides ────────────────────────────────────────────────────────────
export async function getOverride(year, month) {
  const idx = (await getDB()).transaction('monthly_overrides').store.index('year_month')
  const row = await idx.get([year, month])
  return row ? row.limit : null // cents, or null = use annual default
}

export async function setOverride(year, month, limit) {
  const db = await getDB()
  const existing = await db
    .transaction('monthly_overrides')
    .store.index('year_month')
    .get([year, month])
  const row = { id: existing?.id || uid(), year, month, limit }
  await db.put('monthly_overrides', row)
  return row
}

export async function clearOverride(year, month) {
  const db = await getDB()
  const existing = await db
    .transaction('monthly_overrides')
    .store.index('year_month')
    .get([year, month])
  if (existing) await db.delete('monthly_overrides', existing.id)
}

export async function getAllOverrides() {
  return (await getDB()).getAll('monthly_overrides')
}

// ── expenses ─────────────────────────────────────────────────────────────────────
export async function getExpenses() {
  return (await getDB()).getAll('expenses')
}

// Newest first. Tie-break same-day rows by createdAt (entry instant) so the latest-added
// shows on top; rows predating createdAt (no field) sort last within their day, and rows
// with a malformed date (only possible via import) sort last overall.
function byNewest(a, b) {
  const day = (e) => (/^\d{4}-\d{2}/.test(e.date) ? e.date : '')
  const da = day(a), db = day(b)
  if (da !== db) return da < db ? 1 : -1
  const ca = a.createdAt || '', cb = b.createdAt || ''
  return ca < cb ? 1 : ca > cb ? -1 : 0
}

// Pure: the expenses whose note contains `query` (case-insensitive), newest first.
// A blank query matches nothing.
export function searchExpenses(expenses, query) {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return expenses.filter((e) => (e.note || '').toLowerCase().includes(q)).sort(byNewest)
}

// Expenses in a given year+month (month 1-12), newest first.
export async function getExpensesForMonth(year, month) {
  const prefix = monthPrefix(year, month)
  const all = await getExpenses()
  return all
    .filter((e) => String(e.date).slice(0, 7) === prefix)
    .sort(byNewest)
}

export async function saveExpense(exp) {
  const db = await getDB()
  // createdAt = entry instant, set once and preserved across edits. UTC ISO is fine here:
  // it's an ordering timestamp, never decoded back into a calendar day.
  const createdAt =
    exp.createdAt ||
    (exp.id ? (await db.get('expenses', exp.id))?.createdAt : null) ||
    new Date().toISOString()
  const row = {
    id: exp.id || uid(),
    date: exp.date || todayLocale(),
    amount: exp.amount ?? 0, // cents
    categoryId: exp.categoryId || ALTRO_ID,
    note: exp.note ?? '',
    recurringId: exp.recurringId ?? null,
    ignored: exp.ignored ?? false, // tracked, but left out of the budget (see sumExpenses)
    createdAt,
  }
  await db.put('expenses', row)
  return row
}

export async function deleteExpense(id) {
  await (await getDB()).delete('expenses', id)
}

// ── recurring templates ──────────────────────────────────────────────────────────
export async function getRecurringTemplates() {
  return (await (await getDB()).getAll('recurring_templates')).sort(byOrder)
}

// Recurring = fixed monthly costs. They feed the budget (amortized by intervalMonths);
// they are NOT materialized into the expense list.
export async function saveRecurringTemplate(tpl) {
  const db = await getDB()
  const row = {
    id: tpl.id || uid(),
    amount: tpl.amount ?? 0, // cents
    categoryId: tpl.categoryId || ALTRO_ID,
    note: tpl.note ?? '',
    active: tpl.active ?? true,
    intervalMonths: tpl.intervalMonths ?? 1, // cadence: 1=monthly … 12=yearly
    order: await resolveOrder(db, 'recurring_templates', tpl),
  }
  await db.put('recurring_templates', row)
  return row
}

export async function deleteRecurringTemplate(id) {
  await (await getDB()).delete('recurring_templates', id)
}

// ── month locks (budget snapshots) ───────────────────────────────────────────────
// Locking a month freezes its budget side: every active income and fixed cost, already
// amortized to one month, plus that month's override, copied as they are right now.
// A locked month reads its budget from the snapshot, so later edits to incomes, fixed
// costs or overrides only reach unlocked months. Expenses stay live. Snapshot rows are
// self-contained copies (names, category name/icon) so deleting a source keeps history.
const LOCK_STORES = ['incomes', 'recurring_templates', 'monthly_overrides', 'categories', 'expenses', 'month_locks']

function nextMonth(year, month) {
  return month === 12 ? [year + 1, 1] : [year, month + 1]
}

// Pure: build the snapshot row for one month from the live rows. Totals sum the
// per-entry rounded monthly cents, exactly like useBudget's live path.
function buildSnapshot(year, month, { incomes, templates, overrides, categories }) {
  const catById = Object.fromEntries(categories.map((c) => [c.id, c]))
  const ov = overrides.find((o) => o.year === year && o.month === month)
  const incomeRows = incomes
    .filter((i) => i.active)
    .sort(byOrder)
    .map((i) => ({
      sourceId: i.id,
      name: i.name,
      amount: i.amount,
      intervalMonths: i.intervalMonths,
      monthlyAmount: monthlyAmount(i.amount, i.intervalMonths),
    }))
  const fixedRows = templates
    .filter((tp) => tp.active)
    .sort(byOrder)
    .map((tp) => {
      const cat = catById[tp.categoryId]
      return {
        sourceId: tp.id,
        note: tp.note,
        categoryId: tp.categoryId,
        categoryName: cat?.name ?? '',
        categoryIcon: cat?.icon ?? '📦',
        categoryColor: cat?.color ?? '#64748b',
        amount: tp.amount,
        intervalMonths: tp.intervalMonths,
        monthlyAmount: monthlyAmount(tp.amount, tp.intervalMonths),
      }
    })
  const monthlyIncome = incomeRows.reduce((s, r) => s + r.monthlyAmount, 0)
  const monthlyFixed = fixedRows.reduce((s, r) => s + r.monthlyAmount, 0)
  const derivedBudget = monthlyIncome - monthlyFixed
  const override = ov ? ov.limit : null
  return {
    id: monthPrefix(year, month),
    year,
    month,
    lockedOn: todayLocale(), // local calendar day, for display
    lockedAt: new Date().toISOString(), // instant, for ordering only
    incomes: incomeRows,
    fixed: fixedRows,
    override,
    monthlyIncome,
    monthlyFixed,
    derivedBudget,
    monthlyBudget: override ?? derivedBudget,
  }
}

export async function getLock(year, month) {
  return (await (await getDB()).get('month_locks', monthPrefix(year, month))) ?? null
}

export async function getAllLocks() {
  return (await getDB()).getAll('month_locks')
}

// First month ('YYYY-MM') holding an expense or override, or `fallback` if none is earlier.
// Malformed dates are skipped so they can't widen the range.
function firstDataMonth(fallback, { expenses, overrides }) {
  let first = fallback
  for (const k of [
    ...expenses.map((e) => String(e.date).slice(0, 7)),
    ...overrides.map((o) => monthPrefix(o.year, o.month)),
  ]) {
    if (/^\d{4}-\d{2}$/.test(k) && k < first) first = k
  }
  return first
}

// Months a lock would newly cover, oldest first, as [year, month] pairs: just the target,
// or with `andBefore` every month from the first one holding an expense or override up to
// the target. Already-locked months are left out (never overwritten).
function monthsToLock(year, month, andBefore, { expenses, overrides, lockedKeys }) {
  const target = monthPrefix(year, month)
  const start = andBefore ? firstDataMonth(target, { expenses, overrides }) : target
  const locked = new Set(lockedKeys)
  const out = []
  let [y, m] = [Number(start.slice(0, 4)), Number(start.slice(5, 7))]
  while (monthPrefix(y, m) <= target) {
    if (!locked.has(monthPrefix(y, m))) out.push([y, m])
    ;[y, m] = nextMonth(y, m)
  }
  return out
}

// What "lock this month and every earlier one" would do, for the confirm sheet:
// { from: [year, month] | null, count }.
export async function previewLockThrough(year, month) {
  const db = await getDB()
  const [expenses, overrides, lockedKeys] = await Promise.all([
    db.getAll('expenses'),
    db.getAll('monthly_overrides'),
    db.getAllKeys('month_locks'),
  ])
  const months = monthsToLock(year, month, true, { expenses, overrides, lockedKeys })
  return { from: months[0] ?? null, count: months.length }
}

// Lock year+month; with `andBefore`, also every earlier month (see monthsToLock).
// One transaction. Returns how many months were newly locked.
export async function lockMonths(year, month, { andBefore = false } = {}) {
  const db = await getDB()
  const tx = db.transaction(LOCK_STORES, 'readwrite')
  const [incomes, templates, overrides, categories, expenses, lockedKeys] = await Promise.all([
    tx.objectStore('incomes').getAll(),
    tx.objectStore('recurring_templates').getAll(),
    tx.objectStore('monthly_overrides').getAll(),
    tx.objectStore('categories').getAll(),
    tx.objectStore('expenses').getAll(),
    tx.objectStore('month_locks').getAllKeys(),
  ])
  const months = monthsToLock(year, month, andBefore, { expenses, overrides, lockedKeys })
  const live = { incomes, templates, overrides, categories }
  const store = tx.objectStore('month_locks')
  for (const [y, m] of months) store.put(buildSnapshot(y, m, live))
  await tx.done
  return months.length
}

export async function unlockMonth(year, month) {
  await (await getDB()).delete('month_locks', monthPrefix(year, month))
}

// ── spending by category ─────────────────────────────────────────────────────────
// Pure: every amount that counts as spending, as { category, amount } plus either the
// `expense` it comes from or, for recurring costs, the `fixed` cost. There is one fixed
// entry per cost and month in `fixedMonths` ([year, month] pairs, oldest first), worth its
// per-month amortized cents, read from the snapshot when that month is locked, so totals
// match the budget. A category that no longer exists falls back to the snapshot's copy,
// then to Altro.
function spendingEntries({ expenses, fixedMonths, templates, locks, categories }) {
  const live = Object.fromEntries(categories.map((c) => [c.id, c]))
  const altro = live[ALTRO_ID] ?? { id: ALTRO_ID, name: 'Altro', icon: '📦', color: '#64748b' }
  const lockById = Object.fromEntries(locks.map((l) => [l.id, l]))
  const entries = expenses.map((e) => ({ category: live[e.categoryId] ?? altro, amount: e.amount, expense: e }))
  const addFixed = (category, amount, id, { note, amount: fullAmount, intervalMonths }) =>
    entries.push({ category, amount, fixed: { id, note, amount: fullAmount, intervalMonths } })

  const active = templates.filter((tp) => tp.active)
  for (const [y, m] of fixedMonths) {
    const lock = lockById[monthPrefix(y, m)]
    if (lock) {
      for (const r of lock.fixed) {
        const frozen = r.categoryName
          ? { id: r.categoryId, name: r.categoryName, icon: r.categoryIcon, color: r.categoryColor }
          : altro
        addFixed(live[r.categoryId] ?? frozen, r.monthlyAmount, r.sourceId, r)
      }
    } else {
      for (const tp of active) {
        addFixed(live[tp.categoryId] ?? altro, monthlyAmount(tp.amount, tp.intervalMonths), tp.id, tp)
      }
    }
  }
  return entries
}

// Spending entries for one month, or for a calendar year when `month` is null.
// A month always includes its recurring costs, like the Dashboard. A year includes them
// from the first month with data (or any locked month) up to the current month, so months
// before the app was in use, or still to come, don't add costs. Expenses marked `ignored`
// are left out unless `includeIgnored`; `ignoredTotal` reports them either way.
async function loadSpending(year, month, includeIgnored) {
  const db = await getDB()
  const [all, templates, overrides, categories, locks] = await Promise.all(
    ['expenses', 'recurring_templates', 'monthly_overrides', 'categories', 'month_locks'].map((s) => db.getAll(s)),
  )
  const period = month == null ? `${year}-` : monthPrefix(year, month)
  const inPeriod = all.filter((e) => String(e.date).startsWith(period))

  let months = [month]
  if (month == null) {
    const current = todayLocale().slice(0, 7)
    const first = firstDataMonth(current, { expenses: all, overrides })
    const locked = new Set(locks.map((l) => l.id))
    months = Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => {
      const k = monthPrefix(year, m)
      return k <= current && (k >= first || locked.has(k))
    })
  }
  return {
    entries: spendingEntries({
      expenses: includeIgnored ? inPeriod : inPeriod.filter((e) => !e.ignored),
      fixedMonths: months.map((m) => [year, m]),
      templates,
      locks,
      categories,
    }),
    fixedMonths: months, // month numbers whose recurring costs are counted
    ignoredTotal: sumExpenses(inPeriod).ignored,
  }
}

// Total cents per category over a period (see loadSpending), largest first.
export async function getCategorySpending(year, month = null, { includeIgnored = false } = {}) {
  const { entries, fixedMonths, ignoredTotal } = await loadSpending(year, month, includeIgnored)
  const rows = new Map()
  for (const { category: c, amount, fixed } of entries) {
    if (!rows.has(c.id)) rows.set(c.id, { id: c.id, name: c.name, icon: c.icon, color: c.color, amount: 0, fixed: 0 })
    const row = rows.get(c.id)
    row.amount += amount
    if (fixed) row.fixed += amount
  }
  const list = [...rows.values()].filter((r) => r.amount > 0).sort((a, b) => b.amount - a.amount)
  const total = list.reduce((s, r) => s + r.amount, 0)
  return {
    total,
    fixedTotal: list.reduce((s, r) => s + r.fixed, 0),
    rows: list.map((r) => ({ ...r, share: r.amount / total })),
    fixedMonths,
    ignoredTotal,
  }
}

// What makes up one getCategorySpending row: its expenses, newest first, and its recurring
// costs, one line each with the `total` over the `months` counted. A cost's note, amount
// and cadence are those of the latest month; `varied` marks one whose amount or cadence
// changed between locked months.
export async function getCategoryDetail(categoryId, year, month = null, { includeIgnored = false } = {}) {
  const { entries } = await loadSpending(year, month, includeIgnored)
  const own = entries.filter((e) => e.category.id === categoryId)
  const costs = new Map()
  for (const { amount, fixed } of own) {
    if (!fixed) continue
    const prev = costs.get(fixed.id)
    costs.set(fixed.id, {
      ...fixed,
      total: (prev?.total ?? 0) + amount,
      months: (prev?.months ?? 0) + 1,
      varied: !!prev && (prev.varied || prev.amount !== fixed.amount || prev.intervalMonths !== fixed.intervalMonths),
    })
  }
  const fixedCosts = [...costs.values()].sort((a, b) => b.total - a.total)
  return {
    total: own.reduce((s, e) => s + e.amount, 0),
    fixedTotal: fixedCosts.reduce((s, c) => s + c.total, 0),
    fixedCosts,
    expenses: own.filter((e) => e.expense).map((e) => e.expense).sort(byNewest),
  }
}
