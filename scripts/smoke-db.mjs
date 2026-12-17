// Data-layer smoke check — runs the real queries against fake-indexeddb (no browser).
// Run: node scripts/smoke-db.mjs
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { openDB } from 'idb'
import {
  getCategories,
  getCategoriesMap,
  getSetting,
  saveIncome,
  getIncomes,
  saveExpense,
  getExpenses,
  getExpensesForMonth,
  searchExpenses,
  setOverride,
  getOverride,
  deleteCategory,
  saveRecurringTemplate,
  getRecurringTemplates,
  moveItem,
  deleteRecurringTemplate,
  getLock,
  getAllLocks,
  lockMonths,
  previewLockThrough,
  unlockMonth,
  saveCategory,
  getCategorySpending,
  getCategoryDetail,
} from '../src/db/queries.js'
import { exportAll, importAll, validateBackup } from '../src/db/backup.js'
import { resetData } from '../src/db/db.js'
import { eurosToCents, localTimestamp, monthlyAmount, sanitizeAmount, sumExpenses, todayLocale } from '../src/utils/formatters.js'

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

// ── ignored expenses: tracked, but left out of the budget ──
check('expenses count by default', e.ignored === false)
const spentBefore = sumExpenses(await getExpensesForMonth(y, m))
const sofa = await saveExpense({ amount: 150000, categoryId: 'casa', note: 'Divano', date: today, ignored: true })
const withSofa = await getExpensesForMonth(y, m)
check('ignored expense stays in the month list', withSofa.some((x) => x.id === sofa.id && x.ignored === true))
check('ignored expense does not change the counted total', sumExpenses(withSofa).counted === spentBefore.counted)
check('ignored total is reported apart', sumExpenses(withSofa).ignored === spentBefore.ignored + 150000)
check('rows without the flag count', sumExpenses([{ amount: 700 }, { amount: 300, ignored: true }]).counted === 700)
await saveExpense({ ...sofa, ignored: false })
check('clearing the flag counts the expense again', sumExpenses(await getExpensesForMonth(y, m)).counted === spentBefore.counted + 150000)
await saveExpense({ ...sofa, ignored: true })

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
check('ignored flag survives the round-trip', (await getExpenses()).find((x) => x.id === sofa.id)?.ignored === true)

// ── month locks (budget snapshots) ──
const shiftMonth = (yy, mm, d) => {
  const i = yy * 12 + (mm - 1) + d
  return [Math.floor(i / 12), (i % 12) + 1]
}
const ymKey = (yy, mm) => `${yy}-${String(mm).padStart(2, '0')}`
const [py, pm] = shiftMonth(y, m, -1)
const [oy, om] = shiftMonth(y, m, -3)
check('lockMonths single → 1 newly locked', (await lockMonths(py, pm)) === 1)
let pl = await getLock(py, pm)
check('snapshot totals match live math (3000 / 900 / 2100)', pl?.monthlyIncome === 300000 && pl.monthlyFixed === 90000 && pl.monthlyBudget === 210000)
check('snapshot has no override for that month', pl.override === null && pl.derivedBudget === 210000)
check('snapshot copies active entries, amortized per month', pl.incomes.length === 2 && pl.fixed.length === 2 && pl.incomes.some((r) => r.name === 'Freelance' && r.monthlyAmount === 100000))
check('snapshot fixed rows carry category name/icon/color', pl.fixed.every((r) => r.categoryName === 'Altro' && r.categoryIcon === '📦' && r.categoryColor === '#64748b'))
check('snapshot lockedOn is local YYYY-MM-DD', pl.lockedOn === today)
check('relocking a locked month is a no-op', (await lockMonths(py, pm)) === 0)

const rent = (await getRecurringTemplates()).find((r) => r.note === 'Affitto')
await saveRecurringTemplate({ ...rent, amount: 100000 }) // 800 → 1000
check('locked month unchanged after editing a fixed cost', (await getLock(py, pm)).monthlyBudget === 210000)
const liveFixed = (await getRecurringTemplates()).filter((r) => r.active).reduce((s, r) => s + monthlyAmount(r.amount, r.intervalMonths), 0)
check('unlocked months see the edit (derived 1900)', mIncome - liveFixed === 190000)

await saveExpense({ amount: 300, categoryId: 'altro', date: `${ymKey(oy, om)}-15` })
await saveExpense({ amount: 1, categoryId: 'altro', date: 'garbage' }) // malformed date must not widen the range
const preview = await previewLockThrough(y, m)
check('previewLockThrough reports start month and count', preview.count === 3 && preview.from[0] === oy && preview.from[1] === om)
check('lock-through locks back to first data month, skipping locked', (await lockMonths(y, m, { andBefore: true })) === 3)
check('lock-through covers the gap months', (await getAllLocks()).map((l) => l.id).sort().join() ===
  [shiftMonth(y, m, -3), shiftMonth(y, m, -2), shiftMonth(y, m, -1), [y, m]].map(([a, b]) => ymKey(a, b)).join())
check('earlier locked month kept its original snapshot', (await getLock(py, pm)).monthlyBudget === 210000)
let cl = await getLock(y, m)
check('current-month snapshot freezes its override (1500 cap, 1900 derived)', cl.override === 150000 && cl.monthlyBudget === 150000 && cl.derivedBudget === 190000)
await setOverride(y, m, 99900)
check('changing a locked month override leaves the snapshot', (await getLock(y, m)).monthlyBudget === 150000)
await deleteRecurringTemplate(rent.id)
check('deleting a source keeps snapshot rows', (await getLock(py, pm)).fixed.some((r) => r.note === 'Affitto'))
await unlockMonth(y, m)
check('unlockMonth removes the snapshot', (await getLock(y, m)) === null)

// ── backup with locks: export/import, and old backups without the store ──
const lockDump = await exportAll()
check('export includes month_locks', Array.isArray(lockDump.month_locks) && lockDump.month_locks.length === 3)
const { month_locks: _drop, ...oldFormat } = lockDump
check('validateBackup accepts a backup without month_locks', validateBackup(oldFormat))
check('validateBackup rejects a non-array month_locks', !validateBackup({ ...lockDump, month_locks: {} }))
await importAll(oldFormat)
check('importing an old backup leaves no locks', (await getAllLocks()).length === 0)
await importAll(lockDump)
check('importing a backup restores locks', (await getAllLocks()).length === 3)

// ── spending by category (state: 3 locked months, current month unlocked) ──
const sumRows = (s, k = 'amount') => s.rows.reduce((n, r) => n + r[k], 0)
const liveFixedNow = (await getRecurringTemplates()).filter((r) => r.active).reduce((s, r) => s + monthlyAmount(r.amount, r.intervalMonths), 0)
const curSplit = sumExpenses(await getExpensesForMonth(y, m))
const cur = await getCategorySpending(y, m)
check('unlocked month = live fixed + counted expenses', cur.total === liveFixedNow + curSplit.counted && cur.fixedTotal === liveFixedNow)
check('category rows add up to the total', sumRows(cur) === cur.total && sumRows(cur, 'fixed') === cur.fixedTotal)
check('shares add up to 1, largest first', Math.abs(sumRows(cur, 'share') - 1) < 1e-9 && cur.rows.every((r, i, a) => !i || a[i - 1].amount >= r.amount))
const curAll = await getCategorySpending(y, m, { includeIgnored: true })
check('includeIgnored adds exactly the ignored expenses', curSplit.ignored === 150000 && curAll.total === cur.total + 150000 && cur.ignoredTotal === 150000)
const prev = await getCategorySpending(py, pm)
check('locked month uses its snapshot (rent still 800)', prev.fixedTotal === 90000 && prev.total === 90000 + sumExpenses(await getExpensesForMonth(py, pm)).counted)

const yearStats = await getCategorySpending(y)
let monthsSum = 0
for (const mm of yearStats.fixedMonths) monthsSum += (await getCategorySpending(y, mm)).total
check('year = sum of its months', yearStats.total === monthsSum)
check('year covers first data month (or January) to now', yearStats.fixedMonths[0] === (oy === y ? om : 1) && yearStats.fixedMonths.at(-1) === m)
const nextYear = await getCategorySpending(y + 1)
check('a future year has no recurring costs', nextYear.total === 0 && nextYear.rows.length === 0)

// ── one category in detail: always adds up to its spending row ──
// True when every category row of the period matches its own detail.
async function detailsMatch(year, month, opts) {
  const { rows } = await getCategorySpending(year, month, opts)
  for (const r of rows) {
    const d = await getCategoryDetail(r.id, year, month, opts)
    const listed = d.expenses.reduce((s, x) => s + x.amount, 0) + d.fixedCosts.reduce((s, c) => s + c.total, 0)
    if (d.total !== r.amount || d.fixedTotal !== r.fixed || listed !== r.amount) return false
  }
  return rows.length > 0
}
check('detail matches its row: unlocked month', await detailsMatch(y, m))
check('detail matches its row: locked month', await detailsMatch(py, pm))
check('detail matches its row: year', await detailsMatch(y, null))
check('detail matches its row: with ignored expenses', (await detailsMatch(y, m, { includeIgnored: true })) && (await detailsMatch(y, null, { includeIgnored: true })))
const sofaShown = async (opts) => (await getCategoryDetail('casa', y, m, opts)).expenses.some((x) => x.id === sofa.id)
check('detail lists ignored expenses only when included', !(await sofaShown()) && (await sofaShown({ includeIgnored: true })))
const prevDetail = await getCategoryDetail('altro', py, pm)
check('locked month detail keeps the deleted rent, largest cost first', prevDetail.fixedCosts.map((c) => `${c.note} ${c.total}`).join() === 'Affitto 80000,Assicurazione 10000')
const newestFirst = (await getCategoryDetail('altro', y, null)).expenses
check('detail expenses are newest first', newestFirst.length > 1 && newestFirst.every((x, i, a) => !i || a[i - 1].date >= x.date))
const none = await getCategoryDetail('salute', y, m)
check('detail of an unused category is empty', none.total === 0 && none.expenses.length === 0 && none.fixedCosts.length === 0)

const pets = await saveCategory({ name: 'Animali', icon: '🐶', color: '#eab308' })
const vet = await saveRecurringTemplate({ amount: 24000, categoryId: pets.id, note: 'Assicurazione cane', intervalMonths: 12 })
await lockMonths(y, m)
await deleteCategory(pets.id)
check('deleted category: recurring cost reassigned to Altro', (await getRecurringTemplates()).find((r) => r.id === vet.id).categoryId === 'altro')
check('deleted category: snapshot unchanged', (await getLock(y, m)).fixed.some((r) => r.categoryId === pets.id && r.categoryName === 'Animali'))
check('locked month still shows the deleted category', (await getCategorySpending(y, m)).rows.some((r) => r.name === 'Animali' && r.amount === 2000))
check('detail works for a deleted category in a locked month', (await getCategoryDetail(pets.id, y, m)).fixedCosts[0]?.note === 'Assicurazione cane' && (await detailsMatch(y, m)))
await unlockMonth(y, m)
await saveRecurringTemplate({ ...vet, categoryId: 'gone' }) // orphan left by older versions
const orphan = await getCategorySpending(y, m)
check('orphaned recurring cost counts as Altro', orphan.total === cur.total + 2000 && orphan.rows.find((r) => r.id === 'altro')?.fixed === liveFixedNow + 2000)
check('orphaned recurring cost is listed under Altro', (await getCategoryDetail('altro', y, m)).fixedCosts.some((c) => c.id === vet.id) && (await detailsMatch(y, m)))

// ── search across every month ──
for (const [date, note, createdAt, ignored] of [
  ['2024-03-10', 'Caffè bar', '2024-03-10T08:00:00.000Z'],
  ['2025-11-02', 'caffè', '2025-11-02T08:00:00.000Z'],
  ['2025-11-02', 'CAFFÈ doppio', '2025-11-02T09:00:00.000Z', true],
  ['garbage', 'caffè senza data', '2025-01-01T00:00:00.000Z'],
  ['2025-12-01', 'Tè', '2025-12-01T08:00:00.000Z'],
]) await saveExpense({ amount: 120, categoryId: 'altro', date, note, createdAt, ignored })
const found = searchExpenses(await getExpenses(), '  caffè ')
check(
  'search spans months, any case, newest first, malformed date last',
  found.map((x) => x.note).join('|') === 'CAFFÈ doppio|caffè|Caffè bar|caffè senza data',
)
check('search includes ignored expenses', found[0].ignored === true)
check('blank search matches nothing', searchExpenses(await getExpenses(), '   ').length === 0)

// ── reset ──
await resetData()
check('resetData clears expenses', (await getExpenses()).length === 0)
check('resetData clears incomes', (await getIncomes()).length === 0)
check('resetData re-seeds 8 categories', (await getCategories()).length === 8)
check('resetData clears month locks', (await getAllLocks()).length === 0)

// ── recurring costs over a year: one line per cost, summed across locked months ──
const ly = y - 1 // fully in the past, so it counts only its locked months and those after data starts
await saveExpense({ amount: 100, categoryId: 'casa', date: `${ly}-11-05` })
const lease = await saveRecurringTemplate({ amount: 80000, categoryId: 'casa', note: 'Affitto', intervalMonths: 1 })
await saveRecurringTemplate({ amount: 60000, categoryId: 'casa', note: 'Polizza', intervalMonths: 12 })
await lockMonths(ly, 11)
await saveRecurringTemplate({ ...lease, amount: 85000, note: 'Affitto nuovo' })
const merged = (await getCategoryDetail('casa', ly)).fixedCosts
check('year detail merges a cost whose amount changed', merged.length === 2 && merged[0].total === 165000 && merged[0].months === 2 && merged[0].varied && merged[0].note === 'Affitto nuovo')
check('year detail: an unchanged cost is not marked varied', merged[1].total === 10000 && merged[1].amount === 60000 && merged[1].months === 2 && !merged[1].varied)
await resetData()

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

// ── upgrade v1 → v2: adds month_locks, keeps the user's currency ──
globalThis.indexedDB = new IDBFactory()
const v1 = await openDB('budget-app', 1, {
  upgrade(db) {
    for (const s of ['incomes', 'monthly_overrides', 'categories', 'expenses', 'recurring_templates']) db.createObjectStore(s, { keyPath: 'id' })
    db.createObjectStore('settings', { keyPath: 'key' }).put({ key: 'pref.currency', value: 'USD' })
  },
})
v1.close()
const upgraded = await (await import('../src/db/db.js?upgrade')).getDB()
check('upgrade creates month_locks', upgraded.objectStoreNames.contains('month_locks'))
check('upgrade keeps pref.currency', (await upgraded.get('settings', 'pref.currency'))?.value === 'USD')

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
