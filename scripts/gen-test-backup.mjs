// Generate a realistic backup JSON to import for manual testing. Built through the real
// queries against fake-indexeddb, so the format always matches the app. Dates are relative
// to today: data spans the current month and the 3 before it.
//
// Scenario: the two oldest months are locked while rent is €800; afterwards rent rises to
// €850 and a gym membership is added, so the unlocked months show a smaller budget.
//
// Run: node scripts/gen-test-backup.mjs [output.json]   (default: test-backup.json)
import 'fake-indexeddb/auto'
import { writeFile } from 'node:fs/promises'
import {
  lockMonths,
  saveExpense,
  saveIncome,
  saveRecurringTemplate,
  setOverride,
} from '../src/db/queries.js'
import { exportAll } from '../src/db/backup.js'
import { todayLocale } from '../src/utils/formatters.js'

const out = process.argv[2] || 'test-backup.json'
const today = todayLocale()
const [ty, tm, td] = today.split('-').map(Number)

// [year, month] shifted by d months from the current one.
function shift(d) {
  const i = ty * 12 + (tm - 1) + d
  return [Math.floor(i / 12), (i % 12) + 1]
}
const pad = (n) => String(n).padStart(2, '0')

// ── incomes ──
await saveIncome({ name: 'Stipendio', amount: 210000, intervalMonths: 1 })
await saveIncome({ name: 'Premio annuale', amount: 120000, intervalMonths: 12 })

// ── fixed costs (state at lock time) ──
const rent = await saveRecurringTemplate({ amount: 80000, categoryId: 'casa', note: 'Affitto', intervalMonths: 1 })
await saveRecurringTemplate({ amount: 2990, categoryId: 'casa', note: 'Internet', intervalMonths: 1 })
await saveRecurringTemplate({ amount: 1399, categoryId: 'svago', note: 'Streaming', intervalMonths: 1 })
await saveRecurringTemplate({ amount: 18000, categoryId: 'casa', note: 'Bollette luce e gas', intervalMonths: 2 })
await saveRecurringTemplate({ amount: 48000, categoryId: 'trasporti', note: 'Assicurazione auto', intervalMonths: 12 })

// ── variable expenses: [monthOffset, day, cents, categoryId, note, ignored?] ──
const EXPENSES = [
  [-3, 2, 6420, 'spesa', 'Supermercato'],
  [-3, 5, 4500, 'trasporti', 'Benzina'],
  [-3, 9, 2850, 'cibo', 'Pizza con amici'],
  [-3, 14, 7990, 'abbigliamento', 'Scarpe'],
  [-3, 18, 5875, 'spesa', 'Supermercato'],
  [-3, 23, 1500, 'svago', 'Cinema'],
  [-3, 27, 2400, 'salute', 'Farmacia'],
  [-2, 1, 7110, 'spesa', 'Supermercato'],
  [-2, 4, 5000, 'trasporti', 'Benzina'],
  [-2, 8, 3600, 'cibo', 'Ristorante'],
  [-2, 12, 12000, 'svago', 'Concerto'],
  [-2, 16, 6230, 'spesa', 'Supermercato'],
  [-2, 21, 4800, 'trasporti', 'Benzina'],
  [-2, 25, 950, 'cibo', 'Colazione al bar'],
  [-1, 3, 6890, 'spesa', 'Supermercato'],
  [-1, 6, 5200, 'trasporti', 'Benzina'],
  [-1, 10, 4200, 'cibo', 'Sushi'],
  [-1, 13, 3500, 'salute', 'Visita'],
  [-1, 17, 7340, 'spesa', 'Supermercato'],
  [-1, 22, 2500, 'svago', 'Libri'],
  [-1, 20, 145000, 'casa', 'Divano', true], // paid with spare money, outside the budget
  [-1, 28, 15000, 'altro', 'Regalo'],
  [0, 1, 6650, 'spesa', 'Supermercato'],
  [0, 1, 89900, 'casa', 'Lavatrice', true],
  [0, 4, 4900, 'trasporti', 'Benzina'],
  [0, 7, 2300, 'cibo', 'Aperitivo'],
  [0, 11, 5980, 'abbigliamento', 'Maglione'],
  [0, 14, 7020, 'spesa', 'Supermercato'],
  [0, 20, 3200, 'svago', 'Bowling'],
  [0, 26, 4100, 'cibo', 'Cena fuori'],
]
let written = 0
for (const [d, day, amount, categoryId, note, ignored] of EXPENSES) {
  if (d === 0 && day > td) continue // nothing in the future
  const [y, m] = shift(d)
  const date = `${y}-${pad(m)}-${pad(day)}`
  await saveExpense({ date, amount, categoryId, note, ignored, createdAt: `${date}T12:00:00.000Z` })
  written++
}

// ── a manual cap on one of the locked months ──
const [cy, cm] = shift(-2)
await setOverride(cy, cm, 100000) // €1.000

// ── lock the two oldest months (andBefore reaches back to the first expense month) ──
const locked = await lockMonths(cy, cm, { andBefore: true })

// ── changes after the lock: only the unlocked months see them ──
await saveRecurringTemplate({ ...rent, amount: 85000 }) // rent €800 → €850
await saveRecurringTemplate({ amount: 3500, categoryId: 'salute', note: 'Palestra', intervalMonths: 1 })

await writeFile(out, JSON.stringify(await exportAll(), null, 2))
console.log(`Wrote ${out} (${locked} locked months, ${written} expenses up to ${today})`)
