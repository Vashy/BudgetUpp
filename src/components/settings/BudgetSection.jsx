import { useEffect, useState } from 'react'
import { useT } from '../../i18n/index.jsx'
import { useApp } from '../../state/app.jsx'
import {
  clearOverride,
  getAllOverrides,
  getIncomes,
  getRecurringTemplates,
  setOverride,
} from '../../db/queries.js'
import { eurosToCents, formatEuro, monthlyAmount, sanitizeAmount } from '../../utils/formatters.js'
import Section from './Section.jsx'

const MONTHS_SHORT = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic']
const toEuro = (cents) => (cents / 100).toFixed(2).replace('.', ',')

// Budget is auto-derived (monthly income − monthly fixed expenses). A per-month
// override acts as a manual cap on top of it.
export default function BudgetSection() {
  const t = useT()
  const { dataVersion, reload } = useApp()
  const year = new Date().getFullYear()
  const [derived, setDerived] = useState(0)
  const [overrides, setOverrides] = useState({}) // month -> cents
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [incomes, templates, ovs] = await Promise.all([
        getIncomes(),
        getRecurringTemplates(),
        getAllOverrides(),
      ])
      if (cancelled) return
      const inc = incomes.filter((i) => i.active).reduce((s, i) => s + monthlyAmount(i.amount, i.intervalMonths), 0)
      const fix = templates.filter((tp) => tp.active).reduce((s, tp) => s + monthlyAmount(tp.amount, tp.intervalMonths), 0)
      setDerived(inc - fix)
      const m = {}
      ovs.filter((o) => o.year === year).forEach((o) => {
        m[o.month] = o.limit
      })
      setOverrides(m)
    })()
    return () => {
      cancelled = true
    }
  }, [dataVersion, year])

  async function commitMonth(month, value) {
    const v = value.trim()
    if (v === '') await clearOverride(year, month)
    else await setOverride(year, month, eurosToCents(v))
    reload()
  }

  return (
    <Section title={t('settings.budget')}>
      <div className="rounded-xl bg-slate-800/40 p-3 flex items-center justify-between">
        <span className="text-sm text-slate-400">{t('settings.derivedBudget')}</span>
        <span className="font-semibold">{formatEuro(derived)}</span>
      </div>

      <button onClick={() => setOpen((o) => !o)} className="text-left text-emerald-400 text-sm">
        {open ? '▾' : '▸'} {t('settings.customizeMonths')}
      </button>
      {open && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {MONTHS_SHORT.map((label, i) => {
              const month = i + 1
              const val = overrides[month] != null ? toEuro(overrides[month]) : ''
              return (
                <label key={`${month}-${overrides[month] ?? ''}`} className="flex items-center gap-2 bg-slate-800/40 rounded-xl px-2 py-1.5">
                  <span className="text-xs text-slate-400 w-8 shrink-0">{label}</span>
                  <input
                    className="flex-1 bg-transparent outline-none text-sm min-w-0"
                    inputMode="decimal"
                    defaultValue={val}
                    placeholder={toEuro(derived)}
                    onChange={(e) => {
                      e.target.value = sanitizeAmount(e.target.value)
                    }}
                    onBlur={(e) => commitMonth(month, e.target.value)}
                  />
                </label>
              )
            })}
          </div>
          <p className="text-xs text-slate-500">{t('settings.overrideHint')}</p>
        </>
      )}
    </Section>
  )
}
