import { getDB, ALTRO_ID } from './db.js'
import { todayLocale } from '../utils/formatters.js'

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

// Delete a category and reassign its expenses to Altro, atomically. Altro is non-deletable.
export async function deleteCategory(id) {
  if (id === ALTRO_ID) throw new Error('La categoria "Altro" non può essere eliminata')
  const db = await getDB()
  const tx = db.transaction(['categories', 'expenses'], 'readwrite')
  const expenses = tx.objectStore('expenses')
  const all = await expenses.getAll()
  for (const e of all) {
    if (e.categoryId === id) {
      e.categoryId = ALTRO_ID
      await expenses.put(e)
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

// Expenses in a given year+month (month 1-12), newest first. Tie-break same-day rows by
// createdAt (entry instant) so the latest-added shows on top; rows predating createdAt
// (no field) sort last within their day.
export async function getExpensesForMonth(year, month) {
  const prefix = monthPrefix(year, month)
  const all = await getExpenses()
  return all
    .filter((e) => String(e.date).slice(0, 7) === prefix)
    .sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1
      const ca = a.createdAt || '', cb = b.createdAt || ''
      return ca < cb ? 1 : ca > cb ? -1 : 0
    })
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
