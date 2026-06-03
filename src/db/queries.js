import { getDB, ALTRO_ID } from './db.js'
import { addWeeks, todayLocale } from '../utils/formatters.js'

const uid = () => crypto.randomUUID()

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
  return (await getDB()).getAll('incomes')
}

export async function saveIncome(income) {
  const row = {
    id: income.id || uid(),
    name: income.name ?? '',
    amount: income.amount ?? 0, // cents
    active: income.active ?? true,
  }
  await (await getDB()).put('incomes', row)
  return row
}

export async function deleteIncome(id) {
  await (await getDB()).delete('incomes', id)
}

// ── categories ───────────────────────────────────────────────────────────────────
export async function getCategories() {
  return (await getDB()).getAll('categories')
}

export async function getCategoriesMap() {
  const list = await getCategories()
  return Object.fromEntries(list.map((c) => [c.id, c]))
}

export async function saveCategory(cat) {
  const row = {
    id: cat.id || uid(),
    name: cat.name ?? '',
    icon: cat.icon ?? '📦',
    color: cat.color ?? '#64748b',
  }
  await (await getDB()).put('categories', row)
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

// Expenses in a given year+month (month 1-12), newest first.
export async function getExpensesForMonth(year, month) {
  const prefix = monthPrefix(year, month)
  const all = await getExpenses()
  return all
    .filter((e) => String(e.date).slice(0, 7) === prefix)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

export async function saveExpense(exp) {
  const row = {
    id: exp.id || uid(),
    date: exp.date || todayLocale(),
    amount: exp.amount ?? 0, // cents
    categoryId: exp.categoryId || ALTRO_ID,
    note: exp.note ?? '',
    recurringId: exp.recurringId ?? null,
  }
  await (await getDB()).put('expenses', row)
  return row
}

export async function deleteExpense(id) {
  await (await getDB()).delete('expenses', id)
}

// ── recurring templates ──────────────────────────────────────────────────────────
export async function getRecurringTemplates() {
  return (await getDB()).getAll('recurring_templates')
}

export async function saveRecurringTemplate(tpl) {
  const anchor = tpl.anchorDate || todayLocale()
  const row = {
    id: tpl.id || uid(),
    amount: tpl.amount ?? 0, // cents
    categoryId: tpl.categoryId || ALTRO_ID,
    note: tpl.note ?? '',
    active: tpl.active ?? true,
    intervalWeeks: tpl.intervalWeeks ?? 4,
    anchorDate: anchor,
    nextDueDate: tpl.nextDueDate || anchor,
  }
  await (await getDB()).put('recurring_templates', row)
  return row
}

export async function deleteRecurringTemplate(id) {
  await (await getDB()).delete('recurring_templates', id)
}

// Materialize every due recurring template into real expenses, advancing each cursor
// past today. Catches up missed periods; idempotent (re-running is a no-op once the
// cursor is in the future). Returns the number of expenses created.
export async function materializeDueRecurring() {
  const today = todayLocale()
  const db = await getDB()
  const templates = await db.getAll('recurring_templates')
  let created = 0
  for (const tpl of templates) {
    if (!tpl.active) continue
    let next = tpl.nextDueDate
    let guard = 0
    let changed = false
    while (today >= next && guard < 600) {
      await db.put('expenses', {
        id: crypto.randomUUID(),
        date: next,
        amount: tpl.amount,
        categoryId: tpl.categoryId,
        note: tpl.note,
        recurringId: tpl.id,
      })
      created += 1
      next = addWeeks(next, tpl.intervalWeeks)
      guard += 1
      changed = true
    }
    if (changed) await db.put('recurring_templates', { ...tpl, nextDueDate: next })
  }
  return created
}
