import { useState } from 'react'
import { useT } from '../i18n/index.jsx'
import { useApp } from '../state/app.jsx'
import { useCategories } from '../hooks/useCategories.js'
import { useMonthExpenses } from '../hooks/useMonthExpenses.js'
import { deleteExpense } from '../db/queries.js'
import { formatDate, formatEuro } from '../utils/formatters.js'
import SwipeRow from './SwipeRow.jsx'
import ExpenseDetail from './ExpenseDetail.jsx'

const MONTHS = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre',
]

export default function ExpenseList() {
  const t = useT()
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [search, setSearch] = useState('')
  const [detail, setDetail] = useState(null)

  const { expenses, total, ignoredTotal } = useMonthExpenses(year, month)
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

  const q = search.trim().toLowerCase()
  const filtered = q ? expenses.filter((e) => (e.note || '').toLowerCase().includes(q)) : expenses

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

  const navBtn = 'w-9 h-9 rounded-full bg-slate-800 text-xl leading-none flex items-center justify-center'

  return (
    <div className="flex flex-col gap-3 p-4">
      <header className="flex items-center justify-between">
        <button onClick={() => shift(-1)} className={navBtn} aria-label="prev">‹</button>
        <h1 className="text-lg font-semibold">
          {MONTHS[month - 1]} {year}
        </h1>
        <button onClick={() => shift(1)} className={navBtn} aria-label="next">›</button>
      </header>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t('expenses.search')}
        className="bg-slate-800 rounded-xl px-3 py-2.5 outline-none focus:ring-2 ring-emerald-500"
      />

      {filtered.length === 0 ? (
        <p className="text-slate-500 text-sm py-6 text-center">{t('expenses.empty')}</p>
      ) : (
        <ul className="flex flex-col rounded-xl overflow-hidden divide-y divide-slate-800">
          {filtered.map((e) => {
            const cat = map[e.categoryId]
            return (
              <li key={e.id}>
                <SwipeRow
                  onDelete={() => remove(e)}
                  onClone={() => clone(e)}
                  deleteLabel={t('common.delete')}
                  cloneLabel={t('common.clone')}
                >
                  <button onClick={() => setDetail(e)} className="w-full flex items-center gap-3 p-3 text-left">
                    <span
                      className="w-9 h-9 rounded-full flex items-center justify-center text-lg shrink-0"
                      style={{ backgroundColor: (cat?.color || '#64748b') + '33' }}
                    >
                      {cat?.icon || '📦'}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block truncate">{e.note || cat?.name || '—'}</span>
                      <span className="block text-xs text-slate-500">
                        {formatDate(e.date)}
                        {e.ignored && <span className="text-sky-300"> · {t('expenses.ignored')}</span>}
                      </span>
                    </span>
                    <span className={`font-semibold whitespace-nowrap ${e.ignored ? 'text-slate-500' : ''}`}>
                      {formatEuro(e.amount)}
                    </span>
                  </button>
                </SwipeRow>
              </li>
            )
          })}
        </ul>
      )}

      <div className="flex items-center justify-between px-1 pt-2 text-sm">
        <span className="text-slate-400">{t('expenses.monthTotal')}</span>
        <span className="font-semibold">{formatEuro(total)}</span>
      </div>
      {ignoredTotal > 0 && (
        <div className="flex items-center justify-between px-1 -mt-2 text-xs text-slate-500">
          <span>{t('expenses.ignoredTotal')}</span>
          <span>{formatEuro(ignoredTotal)}</span>
        </div>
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
