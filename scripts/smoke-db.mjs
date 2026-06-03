// Data-layer smoke check — runs the real queries against fake-indexeddb (no browser).
// Run: node scripts/smoke-db.mjs
import 'fake-indexeddb/auto'
import {
  getCategories,
  getCategoriesMap,
  getSetting,
  saveExpense,
  getExpenses,
  getExpensesForMonth,
  setOverride,
  getOverride,
  deleteCategory,
  saveRecurringTemplate,
  getRecurringTemplates,
  materializeDueRecurring,
} from '../src/db/queries.js'
import { exportAll, importAll, validateBackup } from '../src/db/backup.js'
import { addWeeks, todayLocale } from '../src/utils/formatters.js'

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
check('pref.annualLimit defaults to 0', (await getSetting('pref.annualLimit')) === 0)
check('pref.currency defaults to EUR', (await getSetting('pref.currency')) === 'EUR')

const today = todayLocale()
const y = Number(today.slice(0, 4))
const m = Number(today.slice(5, 7))

const e = await saveExpense({ amount: 1234, categoryId: 'cibo', note: 'test', date: today })
const month = await getExpensesForMonth(y, m)
check('expense lands in current month', month.some((x) => x.id === e.id && x.amount === 1234))

await setOverride(y, m, 50000)
check('override round-trips via index', (await getOverride(y, m)) === 50000)

await deleteCategory('cibo')
const map = await getCategoriesMap()
check('deleted category gone', !map['cibo'])
const month2 = await getExpensesForMonth(y, m)
check('orphan expense reassigned to Altro', month2.find((x) => x.id === e.id)?.categoryId === 'altro')

let blocked = false
try {
  await deleteCategory('altro')
} catch {
  blocked = true
}
check('Altro is non-deletable', blocked)

const tpl = await saveRecurringTemplate({ amount: 9999, categoryId: 'casa', note: 'affitto', intervalWeeks: 4 })
check('recurring template gets nextDueDate + intervalWeeks', !!tpl.nextDueDate && tpl.intervalWeeks === 4)
check('recurring template listed', (await getRecurringTemplates()).length === 1)

// ── recurrence materialization (cursor + catch-up) ──
const past = addWeeks(today, -9) // 9 weeks ago → 4-week cadence yields 3 due occurrences
const r = await saveRecurringTemplate({
  amount: 700,
  categoryId: 'altro',
  note: 'catchup',
  intervalWeeks: 4,
  anchorDate: past,
  nextDueDate: past,
})
await materializeDueRecurring()
check('re-running materialize is a no-op (idempotent)', (await materializeDueRecurring()) === 0)
const mine = (await getExpenses()).filter((e) => e.recurringId === r.id).length
check('back-dated 4-week template caught up 3 occurrences', mine === 3)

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
const beforeCount = (await getExpenses()).length
await saveExpense({ amount: 500, categoryId: 'altro', date: today })
check('expense added before restore', (await getExpenses()).length === beforeCount + 1)
await importAll(dump)
check('importAll restores snapshot exactly', (await getExpenses()).length === beforeCount)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
