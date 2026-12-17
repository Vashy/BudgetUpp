import { useLayoutEffect, useRef, useState } from 'react'
import { MONTHS } from '../constants.js'
import { useT } from '../i18n/index.jsx'
import { useCategorySpending } from '../hooks/useCategorySpending.js'
import { formatEuro, formatPercent } from '../utils/formatters.js'
import CategoryDetail from './CategoryDetail.jsx'
import CategoryDonut from './CategoryDonut.jsx'
import SpendingSplit from './SpendingSplit.jsx'
import ToggleRow from './ToggleRow.jsx'

// Spending by category, variable plus recurring, for one month or one calendar year.
// Tapping a donut slice highlights it; tapping a category in the list opens its detail.
export default function Stats() {
  const t = useT()
  const now = new Date()
  const [mode, setMode] = useState('month') // 'month' | 'year'
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1) // 1-12
  const [includeIgnored, setIncludeIgnored] = useState(false)
  const [selectedId, setSelectedId] = useState(null)
  const [openCategory, setOpenCategory] = useState(null) // spending row shown in CategoryDetail
  const isYear = mode === 'year'
  const spending = useCategorySpending(year, isYear ? null : month, includeIgnored)

  function shift(delta) {
    if (isYear) {
      setYear(year + delta)
      return
    }
    const i = year * 12 + (month - 1) + delta
    setYear(Math.floor(i / 12))
    setMonth((i % 12) + 1)
  }

  // The detail replaces this page in the same scroller: start it at the top, and come back
  // to where the list was.
  const listScroll = useRef(0)
  function openDetail(row) {
    listScroll.current = window.scrollY
    setOpenCategory(row)
  }
  useLayoutEffect(() => {
    window.scrollTo(0, openCategory ? 0 : listScroll.current)
  }, [openCategory])

  const toggleSelected = (id) => setSelectedId((cur) => (cur === id ? null : id))

  const periodLabel = isYear ? String(year) : `${MONTHS[month - 1]} ${year}`
  const navBtn = 'w-9 h-9 rounded-full bg-slate-800 text-xl leading-none flex items-center justify-center'

  if (openCategory) {
    return (
      <CategoryDetail
        category={openCategory}
        year={year}
        month={isYear ? null : month}
        periodLabel={periodLabel}
        includeIgnored={includeIgnored}
        onBack={() => setOpenCategory(null)}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-800 p-1 text-sm font-medium">
        {['month', 'year'].map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            aria-pressed={mode === m}
            className={`rounded-lg py-2 ${mode === m ? 'bg-slate-600' : 'text-slate-400'}`}
          >
            {t(`stats.${m}`)}
          </button>
        ))}
      </div>

      <header className="flex items-center justify-between">
        <button onClick={() => shift(-1)} className={navBtn} aria-label="prev">‹</button>
        <h1 className="text-lg font-semibold">{periodLabel}</h1>
        <button onClick={() => shift(1)} className={navBtn} aria-label="next">›</button>
      </header>

      {spending?.ignoredTotal > 0 && (
        <ToggleRow
          label={t('stats.includeIgnored')}
          hint={formatEuro(spending.ignoredTotal)}
          checked={includeIgnored}
          onChange={setIncludeIgnored}
          className="bg-slate-800/60"
        />
      )}

      {spending &&
        (spending.total > 0 ? (
          <Breakdown
            spending={spending}
            isYear={isYear}
            label={t('stats.chartLabel', { period: periodLabel })}
            selectedId={selectedId}
            onSelect={toggleSelected}
            onOpen={openDetail}
          />
        ) : (
          <p className="text-slate-500 text-sm py-10 text-center">{t('stats.empty')}</p>
        ))}
    </div>
  )
}

function Breakdown({ spending, isYear, label, selectedId, onSelect, onOpen }) {
  const t = useT()
  const { rows, total, fixedTotal, fixedMonths } = spending
  const selected = rows.find((r) => r.id === selectedId) // gone from this period ⇒ no selection
  const first = fixedMonths[0]
  const last = fixedMonths[fixedMonths.length - 1]

  return (
    <>
      <section className="rounded-2xl bg-slate-800 p-5 flex flex-col gap-4">
        <CategoryDonut rows={rows} selectedId={selected?.id} onSelect={onSelect} label={label}>
          <span className="text-xs text-slate-400 max-w-full truncate">{selected ? selected.name : t('stats.total')}</span>
          <span className="text-xl font-bold whitespace-nowrap">{formatEuro(selected ? selected.amount : total)}</span>
          {selected && <span className="text-xs text-slate-400">{formatPercent(selected.share)}</span>}
        </CategoryDonut>
        <SpendingSplit total={total} fixedTotal={fixedTotal} />
        {isYear && fixedTotal > 0 && (
          <p className="text-xs text-slate-500 text-center">
            {first === last
              ? t('stats.recurringMonth', { month: MONTHS[first - 1] })
              : t('stats.recurringRange', { from: MONTHS[first - 1], to: MONTHS[last - 1] })}
          </p>
        )}
      </section>

      <ul className="flex flex-col divide-y divide-slate-800 rounded-xl bg-slate-800/40 overflow-hidden">
        {rows.map((r) => (
          <li key={r.id}>
            <button
              onClick={() => onOpen(r)}
              className={`w-full flex items-center gap-3 p-3 text-left ${selected?.id === r.id ? 'bg-slate-700/60' : ''}`}
            >
              <span
                className="w-9 h-9 rounded-full flex items-center justify-center text-lg shrink-0"
                style={{ backgroundColor: r.color + '33' }}
              >
                {r.icon}
              </span>
              <span className="flex-1 min-w-0">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate">{r.name || '—'}</span>
                  <span className="font-semibold whitespace-nowrap">{formatEuro(r.amount)}</span>
                </span>
                <span className="flex items-baseline justify-between gap-2 text-xs text-slate-500">
                  <span className="truncate">{r.fixed > 0 && t('stats.ofWhichRecurring', { amount: formatEuro(r.fixed) })}</span>
                  <span>{formatPercent(r.share)}</span>
                </span>
                <span className="block h-1 mt-1.5 rounded-full bg-slate-700 overflow-hidden">
                  <span className="block h-full rounded-full" style={{ width: `${r.share * 100}%`, backgroundColor: r.color }} />
                </span>
              </span>
              <span className="text-slate-500 text-xl leading-none" aria-hidden="true">›</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
