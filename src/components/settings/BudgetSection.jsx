import { useEffect, useState } from 'react'
import { useT } from '../../i18n/index.jsx'
import { useApp } from '../../state/app.jsx'
import { clearOverride, getAllOverrides, getSetting, setOverride, setSetting } from '../../db/queries.js'
import { eurosToCents, formatEuro } from '../../utils/formatters.js'
import Section from './Section.jsx'

const MONTHS_SHORT = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic']
const FIELD = 'bg-slate-900 rounded-xl px-3 py-3 outline-none focus:ring-2 ring-emerald-500'
const toEuro = (cents) => (cents / 100).toFixed(2).replace('.', ',')

export default function BudgetSection() {
  const t = useT()
  const { dataVersion, reload } = useApp()
  const year = new Date().getFullYear()
  const [annual, setAnnual] = useState('')
  const [annualCents, setAnnualCents] = useState(0)
  const [overrides, setOverrides] = useState({}) // month -> cents
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const a = await getSetting('pref.annualLimit', 0)
      const ovs = await getAllOverrides()
      if (cancelled) return
      setAnnualCents(a)
      setAnnual(a ? toEuro(a) : '')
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

  async function saveAnnual() {
    await setSetting('pref.annualLimit', eurosToCents(annual))
    reload()
  }

  async function commitMonth(month, value) {
    const v = value.trim()
    if (v === '') await clearOverride(year, month)
    else await setOverride(year, month, eurosToCents(v))
    reload()
  }

  const defaultMonthly = Math.round((annualCents || 0) / 12)

  return (
    <Section title={t('settings.budget')}>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-slate-400">{t('settings.annualBudget')}</span>
        <input
          className={FIELD}
          inputMode="decimal"
          value={annual}
          onChange={(e) => setAnnual(e.target.value)}
          onBlur={saveAnnual}
          placeholder="0,00"
        />
      </label>
      <p className="text-sm text-slate-400">{t('settings.perMonth', { amount: formatEuro(defaultMonthly) })}</p>

      <button onClick={() => setOpen((o) => !o)} className="text-left text-emerald-400 text-sm">
        {open ? '▾' : '▸'} {t('settings.customizeMonths')}
      </button>
      {open && (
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
                  placeholder={toEuro(defaultMonthly)}
                  onBlur={(e) => commitMonth(month, e.target.value)}
                />
              </label>
            )
          })}
        </div>
      )}
    </Section>
  )
}
