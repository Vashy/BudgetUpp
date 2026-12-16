import { useState } from 'react'
import { MONTHS } from '../constants.js'
import { useT } from '../i18n/index.jsx'
import { useApp } from '../state/app.jsx'
import { useCategories } from '../hooks/useCategories.js'
import { useExpenseSearch } from '../hooks/useExpenseSearch.js'
import { useMonthExpenses } from '../hooks/useMonthExpenses.js'
import { deleteExpense } from '../db/queries.js'
import { formatEuro, sumExpenses } from '../utils/formatters.js'
import ExpenseDetail from './ExpenseDetail.jsx'
import ExpenseRow from './ExpenseRow.jsx'

const PAGE_SIZE = 50 // search results shown at first, and added by each "load more"

// Split date-sorted expenses into runs of the same month: [{ key: 'YYYY-MM', rows }].
// Malformed dates (only possible via import) share the '' key.
function groupByMonth(expenses) {
  const groups = []
  for (const e of expenses) {
    const key = /^\d{4}-\d{2}/.test(e.date) ? e.date.slice(0, 7) : ''
    if (groups[groups.length - 1]?.key !== key) groups.push({ key, rows: [] })
    groups[groups.length - 1].rows.push(e)
  }
  return groups
}

function monthTitle(key) {
  const name = MONTHS[Number(key.slice(5, 7)) - 1]
  return name ? `${name} ${key.slice(0, 4)}` : '—'
}

// One month at a time, or, while the search box has text, matches from every month.
export default function ExpenseList() {
  const t = useT()
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [detail, setDetail] = useState(null)

  const { expenses, total, ignoredTotal } = useMonthExpenses(year, month)
  const isSearching = search.trim() !== ''
  const results = useExpenseSearch(search) // null until loaded
  const { map } = useCategories()
  const { reload, showToast, openExpenseForm, askConfirm } = useApp()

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

  async function remove(e) {
    if (!(await askConfirm(t('expenses.deleteConfirm'), { confirmLabel: t('common.delete'), danger: true }))) return
    await deleteExpense(e.id)
    reload()
    showToast(t('toast.deleted'))
    setDetail(null)
  }

  function clone(e) {
    openExpenseForm({ amount: e.amount, categoryId: e.categoryId, note: e.note })
    setDetail(null)
  }

  const renderRows = (rows) => (
    <ul className="flex flex-col rounded-xl overflow-hidden divide-y divide-slate-800">
      {rows.map((e) => (
        <li key={e.id}>
          <ExpenseRow
            expense={e}
            category={map[e.categoryId]}
            onOpen={() => setDetail(e)}
            onDelete={() => remove(e)}
            onClone={() => clone(e)}
          />
        </li>
      ))}
    </ul>
  )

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
        onChange={(e) => {
          setSearch(e.target.value)
          setLimit(PAGE_SIZE) // here, not on data changes: deleting a result must keep the loaded pages
        }}
        placeholder={t('expenses.search')}
        className="bg-slate-800 rounded-xl px-3 py-2.5 outline-none focus:ring-2 ring-emerald-500"
      />

      {isSearching ? (
        results && <SearchResults results={results} limit={limit} onLoadMore={() => setLimit(limit + PAGE_SIZE)} renderRows={renderRows} />
      ) : (
        <>
          {expenses.length === 0 ? (
            <p className="text-slate-500 text-sm py-6 text-center">{t('expenses.empty')}</p>
          ) : (
            renderRows(expenses)
          )}
          <Totals label={t('expenses.monthTotal')} total={total} ignoredTotal={ignoredTotal} />
        </>
      )}

      {detail && (
        <ExpenseDetail
          expense={detail}
          onClose={() => setDetail(null)}
          onEdit={() => {
            openExpenseForm(detail)
            setDetail(null)
          }}
          onClone={() => clone(detail)}
          onDelete={() => remove(detail)}
        />
      )}
    </div>
  )
}

// Matches under a heading per month, `limit` rows at a time. The total covers every match,
// loaded or not, so it sits above the list.
function SearchResults({ results, limit, onLoadMore, renderRows }) {
  const t = useT()
  if (results.length === 0) {
    return <p className="text-slate-500 text-sm py-6 text-center">{t('expenses.noResults')}</p>
  }
  const { counted, ignored } = sumExpenses(results)
  const hidden = results.length - limit

  return (
    <>
      <Totals label={t('expenses.resultsTotal', { count: results.length })} total={counted} ignoredTotal={ignored} />
      {groupByMonth(results.slice(0, limit)).map((g) => (
        <section key={g.key} className="flex flex-col gap-2 pt-1">
          <h2 className="px-1 text-sm font-semibold text-slate-400">{monthTitle(g.key)}</h2>
          {renderRows(g.rows)}
        </section>
      ))}
      {hidden > 0 && (
        <button onClick={onLoadMore} className="rounded-xl py-3 bg-slate-800 text-emerald-400 font-medium text-sm">
          {t('expenses.loadMore', { count: hidden })}
        </button>
      )}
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
