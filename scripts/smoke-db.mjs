// Data-layer smoke check — runs the real queries against fake-indexeddb (no browser).
// Run: node scripts/smoke-db.mjs
import 'fake-indexeddb/auto'
import {
  getCategories,
  getCategoriesMap,
  getSetting,
  saveIncome,
  getIncomes,
  saveExpense,
  getExpenses,
  getExpensesForMonth,
  setOverride,
  getOverride,
  deleteCategory,
  saveRecurringTemplate,
  getRecurringTemplates,
  moveItem,
} from '../src/db/queries.js'
import { exportAll, importAll, validateBackup } from '../src/db/backup.js'
import { resetData } from '../src/db/db.js'
import { eurosToCents, localTimestamp, monthlyAmount, sanitizeAmount, todayLocale } from '../src/utils/formatters.js'

let pass = 0
let fail = 0
function check(name, cond) {
  if (cond) {
    pass++
    console.log('✓', name)
  } else {
    fail++
    console.error('✗', name)
  }
}

const cats = await getCategories()
check('8 seed categories', cats.length === 8)
check('Altro seeded with sentinel id', cats.some((c) => c.id === 'altro' && c.name === 'Altro'))
check('pref.currency defaults to EUR', (await getSetting('pref.currency')) === 'EUR')

const today = todayLocale()
const y = Number(today.slice(0, 4))
const m = Number(today.slice(5, 7))

// ── variable expense + category reassign ──
const e = await saveExpense({ amount: 1234, categoryId: 'cibo', note: 'test', date: today })
check('expense lands in current month', (await getExpensesForMonth(y, m)).some((x) => x.id === e.id))

// ── same-day rows order by createdAt, newest first ──
const older = await saveExpense({ amount: 100, categoryId: 'altro', date: today, createdAt: '2000-01-01T10:00:00.000Z' })
const newer = await saveExpense({ amount: 200, categoryId: 'altro', date: today, createdAt: '2000-01-01T11:00:00.000Z' })
const sameDay = (await getExpensesForMonth(y, m)).filter((x) => x.id === older.id || x.id === newer.id)
check('same-day rows ordered by createdAt desc', sameDay[0]?.id === newer.id && sameDay[1]?.id === older.id)
const edited = await saveExpense({ id: newer.id, amount: 999, categoryId: 'altro', date: today })
check('edit preserves createdAt', edited.createdAt === newer.createdAt)
await deleteCategory('cibo')
check('deleted category gone', !(await getCategoriesMap())['cibo'])
check(
  'orphan expense reassigned to Altro',
  (await getExpensesForMonth(y, m)).find((x) => x.id === e.id)?.categoryId === 'altro',
)
let blocked = false
try {
  await deleteCategory('altro')
} catch {
  blocked = true
}
check('Altro is non-deletable', blocked)

// ── monthly amortization helper ──
check('monthlyAmount annual /12', monthlyAmount(120000, 12) === 10000)
check('monthlyAmount quarterly /3', monthlyAmount(300000, 3) === 100000)
check('monthlyAmount monthly /1', monthlyAmount(200000, 1) === 200000)

// ── amount input (dot OR comma as decimal, single separator) ──
check('sanitizeAmount strips letters', sanitizeAmount('12a,3b4') === '12,34')
check('sanitizeAmount allows a dot decimal', sanitizeAmount('12.50') === '12.50')
check('sanitizeAmount keeps only the first separator', sanitizeAmount('1.2,3') === '1.23')
check('eurosToCents parses comma decimal', eurosToCents('12,50') === 1250)
check('eurosToCents parses dot decimal', eurosToCents('12.50') === 1250)
check('localTimestamp YYYY-MM-DD_HH-MM-SS', localTimestamp(new Date(2026, 5, 4, 9, 5, 3)) === '2026-06-04_09-05-03')

// ── derived budget (replicates useBudget) ──
await saveIncome({ name: 'Stipendio', amount: 200000, intervalMonths: 1 }) // 2000/mo
await saveIncome({ name: 'Freelance', amount: 300000, intervalMonths: 3 }) // 1000/mo
await saveRecurringTemplate({ amount: 80000, categoryId: 'altro', note: 'Affitto', intervalMonths: 1 }) // 800/mo
await saveRecurringTemplate({ amount: 120000, categoryId: 'altro', note: 'Assicurazione', intervalMonths: 12 }) // 100/mo
const mIncome = (await getIncomes()).filter((i) => i.active).reduce((s, i) => s + monthlyAmount(i.amount, i.intervalMonths), 0)
const mFixed = (await getRecurringTemplates()).filter((r) => r.active).reduce((s, r) => s + monthlyAmount(r.amount, r.intervalMonths), 0)
check('monthly income amortized = 3000', mIncome === 300000)
check('monthly fixed amortized = 900', mFixed === 90000)
const derived = mIncome - mFixed
check('derived budget = 2100', derived === 210000)

// ── override acts as a manual cap ──
await setOverride(y, m, 150000)
const ov = await getOverride(y, m)
check('override caps the budget at 1500', (ov != null ? ov : derived) === 150000)

// ── recurring is NOT materialized into the expense list ──
check('no expense carries a recurringId', (await getExpenses()).every((x) => !x.recurringId))

// ── backup round-trip ──
const dump = await exportAll()
check('export envelope is version 1', dump.version === 1)
check(
  'export includes all stores as arrays',
  ['incomes', 'settings', 'monthly_overrides', 'categories', 'expenses', 'recurring_templates'].every(
    (s) => Array.isArray(dump[s]),
  ),
)
check('validateBackup rejects wrong version', !validateBackup({ version: 2 }))
const before = (await getExpenses()).length
await saveExpense({ amount: 500, categoryId: 'altro', date: today })
check('expense added before restore', (await getExpenses()).length === before + 1)
await importAll(dump)
check('importAll restores snapshot exactly', (await getExpenses()).length === before)

// ── reset ──
await resetData()
check('resetData clears expenses', (await getExpenses()).length === 0)
check('resetData clears incomes', (await getIncomes()).length === 0)
check('resetData re-seeds 8 categories', (await getCategories()).length === 8)

// ── reorder ──
check('seeded categories sorted by order (cibo first)', (await getCategories())[0].id === 'cibo')
await moveItem('categories', 'cibo', 'down')
check('moveItem down reorders (cibo no longer first)', (await getCategories())[0].id !== 'cibo')

const ra = await saveIncome({ name: 'A', amount: 100, intervalMonths: 1 })
const rb = await saveIncome({ name: 'B', amount: 200, intervalMonths: 1 })
check(
  'new incomes appended in order',
  (await getIncomes()).findIndex((x) => x.id === ra.id) < (await getIncomes()).findIndex((x) => x.id === rb.id),
)
await moveItem('incomes', rb.id, 'up')
check('moveItem up swaps neighbors', (await getIncomes())[0].id === rb.id)
await saveIncome({ id: rb.id, name: 'B2', amount: 222, intervalMonths: 1 }) // no order passed
check('edit preserves order', (await getIncomes())[0].id === rb.id)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
