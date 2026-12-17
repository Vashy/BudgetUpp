import { useState } from 'react'
import { MONTHS } from '../constants.js'
import { useT } from '../i18n/index.jsx'
import { useExpenseSearch } from '../hooks/useExpenseSearch.js'
import { useMonthExpenses } from '../hooks/useMonthExpenses.js'
import { formatEuro, sumExpenses } from '../utils/formatters.js'
import ExpenseRows from './ExpenseRows.jsx'

// One month at a time, or, while the search box has text, matches from every month.
export default function ExpenseList() {
  const t = useT()
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [search, setSearch] = useState('')

  const { expenses, total, ignoredTotal } = useMonthExpenses(year, month)
  const isSearching = search.trim() !== ''
  const results = useExpenseSearch(search) // null until loaded

  function shift(delta) {
    let m = month + delta
    let y = year
    if (m < 1) {
      m = 12
      y -= 1
    } else if (m > 12) {
      m = 1
      y += 1
    }
    setMonth(m)
    setYear(y)
  }

  const navBtn = 'w-9 h-9 rounded-full bg-slate-800 text-xl leading-none flex items-center justify-center'

  return (
    <div className="flex flex-col gap-3 p-4">
      {isSearching ? (
        <header className="h-9 flex items-center justify-center">
          <h1 className="text-lg font-semibold">{t('expenses.allMonths')}</h1>
        </header>
      ) : (
        <header className="flex items-center justify-between">
          <button onClick={() => shift(-1)} className={navBtn} aria-label="prev">‹</button>
          <h1 className="text-lg font-semibold">
            {MONTHS[month - 1]} {year}
          </h1>
          <button onClick={() => shift(1)} className={navBtn} aria-label="next">›</button>
        </header>
      )}

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t('expenses.search')}
        className="bg-slate-800 rounded-xl px-3 py-2.5 outline-none focus:ring-2 ring-emerald-500"
      />

      {isSearching ? (
        results && <SearchResults results={results} search={search} />
      ) : (
        <>
          {expenses.length === 0 ? (
            <p className="text-slate-500 text-sm py-6 text-center">{t('expenses.empty')}</p>
          ) : (
            <ExpenseRows expenses={expenses} />
          )}
          <Totals label={t('expenses.monthTotal')} total={total} ignoredTotal={ignoredTotal} />
        </>
      )}
    </div>
  )
}

// Matches under a heading per month. The total covers every match, loaded or not, so it
// sits above the list.
function SearchResults({ results, search }) {
  const t = useT()
  if (results.length === 0) {
    return <p className="text-slate-500 text-sm py-6 text-center">{t('expenses.noResults')}</p>
  }
  const { counted, ignored } = sumExpenses(results)

  return (
    <>
      <Totals label={t('expenses.resultsTotal', { count: results.length })} total={counted} ignoredTotal={ignored} />
      {/* Keyed by the text, so typing starts again from the first page; deleting a result doesn't. */}
      <ExpenseRows key={search} expenses={results} byMonth paged />
    </>
  )
}

function Totals({ label, total, ignoredTotal }) {
  const t = useT()
  return (
    <div className="px-1 pt-2">
      <div className="flex items-center justify-between text-sm">
        <span className="text-slate-400">{label}</span>
        <span className="font-semibold">{formatEuro(total)}</span>
      </div>
      {ignoredTotal > 0 && (
        <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
          <span>{t('expenses.ignoredTotal')}</span>
          <span>{formatEuro(ignoredTotal)}</span>
        </div>
      )}
    </div>
  )
}
