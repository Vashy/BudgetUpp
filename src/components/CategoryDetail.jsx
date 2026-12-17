import { useT } from '../i18n/index.jsx'
import { useCategoryDetail } from '../hooks/useCategoryDetail.js'
import { useCloseRequest } from '../hooks/useCloseRequest.js'
import { formatEuro } from '../utils/formatters.js'
import ExpenseRows from './ExpenseRows.jsx'
import SpendingSplit from './SpendingSplit.jsx'

// Stats subpage: what makes up one category's spending in the period Stats is showing.
// `category` is the tapped spending row, not a lookup: a locked month can still show a
// category that was deleted since. `month` is null for a whole year.
export default function CategoryDetail({ category, year, month, periodLabel, includeIgnored, onBack }) {
  const t = useT()
  const detail = useCategoryDetail(category.id, year, month, includeIgnored)
  useCloseRequest(onBack)

  return (
    <div className="flex flex-col gap-4 p-4">
      <header className="flex items-center gap-3">
        <button
          onClick={onBack}
          className="w-9 h-9 shrink-0 rounded-full bg-slate-800 text-xl leading-none flex items-center justify-center"
          aria-label={t('common.back')}
        >
          ‹
        </button>
        <span
          className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-lg"
          style={{ backgroundColor: category.color + '33' }}
        >
          {category.icon}
        </span>
        <div className="flex-1 min-w-0">
          <h1 className="text-lg font-semibold leading-tight truncate">{category.name || '—'}</h1>
          <p className="text-xs text-slate-400">{periodLabel}</p>
        </div>
      </header>

      {detail && <Content detail={detail} category={category} isYear={month == null} />}
    </div>
  )
}

function Content({ detail, category, isYear }) {
  const t = useT()
  const { total, fixedTotal, fixedCosts, expenses } = detail
  // Reachable by deleting or moving the last expense from here.
  if (fixedCosts.length === 0 && expenses.length === 0) {
    return <p className="text-slate-500 text-sm py-10 text-center">{t('stats.empty')}</p>
  }

  return (
    <>
      <section className="rounded-2xl bg-slate-800 p-5 flex flex-col gap-4">
        <div className="text-center">
          <p className="text-xs text-slate-400">{t('stats.total')}</p>
          <p className="text-2xl font-bold">{formatEuro(total)}</p>
        </div>
        <SpendingSplit total={total} fixedTotal={fixedTotal} />
      </section>

      {fixedCosts.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-semibold text-slate-400">{t('stats.recurring')}</h2>
          <ul className="flex flex-col divide-y divide-slate-800 rounded-xl bg-slate-800/40 overflow-hidden">
            {fixedCosts.map((c) => (
              <FixedCostRow key={c.id} cost={c} category={category} isYear={isYear} />
            ))}
          </ul>
        </section>
      )}

      {expenses.length > 0 && (
        <section className="flex flex-col gap-2">
          {/* In year view the month headings already introduce the rows. */}
          {!isYear && <h2 className="px-1 text-sm font-semibold text-slate-400">{t('expenses.title')}</h2>}
          <ExpenseRows expenses={expenses} byMonth={isYear} paged />
        </section>
      )}
    </>
  )
}

// Read-only: recurring costs are edited in Settings. The bold figure is the share counted in
// the period; the hint gives the real amount when that differs (a yearly bill in one month).
function FixedCostRow({ cost: c, category, isYear }) {
  const t = useT()
  const hint = [
    ...(c.varied ? [t('stats.varied')] : [c.amount !== c.total && formatEuro(c.amount), t(`recurrence.${c.intervalMonths || 1}`)]),
    isYear && (c.months === 1 ? t('stats.oneMonth') : t('stats.manyMonths', { count: c.months })),
  ].filter(Boolean)

  return (
    <li className="flex items-center gap-3 p-3">
      <span
        className="w-9 h-9 rounded-full flex items-center justify-center text-lg shrink-0"
        style={{ backgroundColor: category.color + '33' }}
      >
        {category.icon}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block truncate">{c.note || category.name || '—'}</span>
        <span className="block text-xs text-slate-500">{hint.join(' · ')}</span>
      </span>
      <span className="font-semibold whitespace-nowrap">{formatEuro(c.total)}</span>
    </li>
  )
}
