import { useState } from 'react'
import { useT } from '../i18n/index.jsx'
import { useApp } from '../state/app.jsx'
import { useBudget } from '../hooks/useBudget.js'
import { useCategories } from '../hooks/useCategories.js'
import { useBackupReminder } from '../hooks/useBackupReminder.js'
import { downloadBackup, snoozeReminder } from '../db/backup.js'
import { deleteExpense, lockMonths, previewLockThrough, unlockMonth } from '../db/queries.js'
import { formatDate, formatEuro } from '../utils/formatters.js'
import ExpenseDetail from './ExpenseDetail.jsx'
import Modal from './Modal.jsx'

const MONTHS = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre',
]

// Color of `remaining` by how much of the budget is left.
function colorFor(ratio) {
  if (ratio >= 0.5) return { text: 'text-emerald-400', bar: 'bg-emerald-500' }
  if (ratio >= 0.2) return { text: 'text-amber-400', bar: 'bg-amber-500' }
  return { text: 'text-rose-400', bar: 'bg-rose-500' } // includes remaining < 0
}

export default function Dashboard({ onNavigate }) {
  const t = useT()
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1) // 1-12
  const budget = useBudget(year, month)
  const { map } = useCategories()
  const { openExpenseForm, reload, showToast, askConfirm } = useApp()
  const reminder = useBackupReminder()
  const [detail, setDetail] = useState(null)
  const [lockSheet, setLockSheet] = useState(null) // null | { from: [y, m] | null, count }
  const monthLabel = `${MONTHS[month - 1]} ${year}`

  async function removeExpense(e) {
    if (!(await askConfirm(t('expenses.deleteConfirm'), { confirmLabel: t('common.delete'), danger: true }))) return
    await deleteExpense(e.id)
    reload()
    showToast(t('toast.deleted'))
    setDetail(null)
  }
  function cloneExpense(e) {
    openExpenseForm({ amount: e.amount, categoryId: e.categoryId, note: e.note })
    setDetail(null)
  }

  async function exportNow() {
    const ok = await downloadBackup()
    if (!ok) return
    reload()
    showToast(t('backup.exportDone'))
  }
  async function snooze() {
    await snoozeReminder(3)
    reload()
  }

  async function openLockSheet() {
    setLockSheet(await previewLockThrough(year, month))
  }
  async function lock(andBefore) {
    const n = await lockMonths(year, month, { andBefore })
    setLockSheet(null)
    reload()
    if (n === 0) showToast(t('lock.alreadyLocked'))
    else showToast(n > 1 ? t('lock.lockedMany', { count: n }) : t('lock.locked'))
  }
  async function unlock() {
    const ok = await askConfirm(t('lock.unlockConfirm', { month: monthLabel }), {
      confirmLabel: t('lock.unlockCta'),
      danger: true,
    })
    if (!ok) return
    await unlockMonth(year, month)
    reload()
    showToast(t('lock.unlocked'))
  }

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

  const ratio = budget.monthlyBudget > 0 ? budget.remaining / budget.monthlyBudget : 0
  const spentRatio = budget.monthlyBudget > 0 ? Math.min(1, budget.spentThisMonth / budget.monthlyBudget) : 0
  const c = colorFor(ratio)
  const latest = (budget.expenses || []).slice(0, 10)
  const navBtn = 'w-9 h-9 rounded-full bg-slate-800 text-xl leading-none flex items-center justify-center'

  return (
    <div className="flex flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <button onClick={() => shift(-1)} className={navBtn} aria-label="prev">‹</button>
        <div className="flex items-center gap-1">
          <h1 className="text-lg font-semibold">{monthLabel}</h1>
          <button
            onClick={() => (budget.lock ? unlock() : openLockSheet())}
            className={`w-9 h-9 flex items-center justify-center text-lg ${budget.lock ? '' : 'opacity-40'}`}
            aria-label={budget.lock ? t('lock.unlockAria') : t('lock.lockAria')}
          >
            {budget.lock ? '🔒' : '🔓'}
          </button>
        </div>
        <button onClick={() => shift(1)} className={navBtn} aria-label="next">›</button>
      </header>
      {budget.lock && (
        <p className="-mt-3 text-center text-xs text-slate-500">
          {t('lock.lockedOn', { date: formatDate(budget.lock.lockedOn) })}
        </p>
      )}

      {reminder?.show && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 flex flex-col gap-2">
          <span className="text-sm">
            💾{' '}
            {reminder.lastExportDate
              ? t('backup.reminder.ago', { days: reminder.daysSinceExport })
              : t('backup.reminder.never')}
          </span>
          <div className="flex items-center gap-3">
            <button onClick={exportNow} className="text-amber-200 font-medium text-sm">
              {t('backup.reminder.exportNow')}
            </button>
            <button onClick={snooze} className="text-slate-400 text-sm ml-auto">
              {t('backup.reminder.snooze')}
            </button>
          </div>
        </div>
      )}

      {budget.hasBudget ? (
        <section className="rounded-2xl bg-slate-800 p-6 min-h-[35vh] flex flex-col justify-center gap-3">
          <p className="text-slate-400 text-sm">{t('dashboard.remainingLabel')}</p>
          <p className={`text-5xl font-bold ${c.text}`}>{formatEuro(budget.remaining)}</p>
          <p className="text-slate-400 text-sm">
            {t('dashboard.spentOf', {
              spent: formatEuro(budget.spentThisMonth),
              limit: formatEuro(budget.monthlyBudget),
            })}
            {budget.ignoredThisMonth > 0 && (
              <span className="block text-xs text-slate-500">
                {t('dashboard.ignoredSpent', { amount: formatEuro(budget.ignoredThisMonth) })}
              </span>
            )}
          </p>
          <div className="h-2 rounded-full bg-slate-700 overflow-hidden">
            <div className={`h-full ${c.bar} transition-all`} style={{ width: `${spentRatio * 100}%` }} />
          </div>
        </section>
      ) : (
        <section className="rounded-2xl bg-slate-800 p-6 min-h-[35vh] flex flex-col items-center justify-center gap-3 text-center">
          <p className="text-xl font-semibold">{t('dashboard.emptyBudget')}</p>
          <button onClick={() => onNavigate('settings')} className="bg-emerald-600 rounded-xl px-4 py-2 font-medium">
            {t('dashboard.emptyBudgetCta')}
          </button>
        </section>
      )}

      <section className="rounded-2xl bg-slate-800/60 p-4 grid grid-cols-3 gap-2 text-sm">
        <div>
          <p className="text-slate-400">{t('dashboard.income')}</p>
          <p className="font-semibold text-emerald-300">{formatEuro(budget.monthlyIncome)}</p>
        </div>
        <div>
          <p className="text-slate-400">{t('dashboard.fixed')}</p>
          <p className="font-semibold text-rose-300">{formatEuro(budget.monthlyFixed)}</p>
        </div>
        <div>
          <p className="text-slate-400">{t('dashboard.budget')}{budget.isOverridden ? ' *' : ''}</p>
          <p className="font-semibold">{formatEuro(budget.monthlyBudget)}</p>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">{t('dashboard.latestExpenses')}</h2>
          <button onClick={() => onNavigate('expenses')} className="text-emerald-400 text-sm">
            {t('dashboard.seeAll')}
          </button>
        </div>
        {latest.length === 0 ? (
          <p className="text-slate-500 text-sm py-4">{t('dashboard.noExpenses')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-slate-800 rounded-xl bg-slate-800/40 overflow-hidden">
            {latest.map((e) => {
              const cat = map[e.categoryId]
              return (
                <li key={e.id}>
                  <button onClick={() => setDetail(e)} className="w-full flex items-center gap-3 p-3 text-left">
                    <span className="text-xl">{cat?.icon || '📦'}</span>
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
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <button
        onClick={() => openExpenseForm({})}
        className="fixed bottom-20 right-4 z-40 w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-500 shadow-lg text-3xl leading-none flex items-center justify-center"
        aria-label={t('common.add')}
      >
        +
      </button>

      {lockSheet && (
        <Modal title={t('lock.title', { month: monthLabel })} onClose={() => setLockSheet(null)}>
          <p className="text-sm text-slate-400 mb-4">{t('lock.hint')}</p>
          <div className="flex flex-col gap-2">
            <button onClick={() => lock(false)} className="bg-emerald-600 rounded-xl px-4 py-3 font-medium">
              {t('lock.lockThis')}
            </button>
            {lockSheet.count > 1 && (
              <button onClick={() => lock(true)} className="bg-slate-700 rounded-xl px-4 py-3 font-medium">
                {t('lock.lockThrough')}
                <span className="block text-xs font-normal text-slate-400">
                  {t('lock.throughRange', {
                    from: `${MONTHS[lockSheet.from[1] - 1]} ${lockSheet.from[0]}`,
                    count: lockSheet.count,
                  })}
                </span>
              </button>
            )}
            <button onClick={() => setLockSheet(null)} className="text-slate-400 px-4 py-2">
              {t('common.cancel')}
            </button>
          </div>
        </Modal>
      )}

      {detail && (
        <ExpenseDetail
          expense={detail}
          onClose={() => setDetail(null)}
          onEdit={() => {
            openExpenseForm(detail)
            setDetail(null)
          }}
          onClone={() => cloneExpense(detail)}
          onDelete={() => removeExpense(detail)}
        />
      )}
    </div>
  )
}
