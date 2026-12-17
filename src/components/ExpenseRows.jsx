import { useState } from 'react'
import { MONTHS } from '../constants.js'
import { useT } from '../i18n/index.jsx'
import { useApp } from '../state/app.jsx'
import { useCategories } from '../hooks/useCategories.js'
import { deleteExpense } from '../db/queries.js'
import ExpenseDetail from './ExpenseDetail.jsx'
import ExpenseRow from './ExpenseRow.jsx'

const PAGE_SIZE = 50 // rows shown at first, and added by each "load more", when `paged`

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

// Date-sorted expenses with everything a row can do: open its detail, edit, clone, delete.
// `byMonth` adds a heading per month. Remount (via `key`) to go back to the first page.
export default function ExpenseRows({ expenses, byMonth = false, paged = false }) {
  const t = useT()
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [detail, setDetail] = useState(null)
  const { map } = useCategories()
  const { reload, showToast, openExpenseForm, askConfirm } = useApp()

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

  const shown = paged ? expenses.slice(0, limit) : expenses
  const hidden = expenses.length - shown.length

  return (
    <>
      {byMonth
        ? groupByMonth(shown).map((g) => (
            <section key={g.key} className="flex flex-col gap-2 pt-1">
              <h2 className="px-1 text-sm font-semibold text-slate-400">{monthTitle(g.key)}</h2>
              {renderRows(g.rows)}
            </section>
          ))
        : renderRows(shown)}
      {hidden > 0 && (
        <button
          onClick={() => setLimit(limit + PAGE_SIZE)}
          className="rounded-xl py-3 bg-slate-800 text-emerald-400 font-medium text-sm"
        >
          {t('expenses.loadMore', { count: hidden })}
        </button>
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
    </>
  )
}
