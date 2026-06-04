import { useState } from 'react'
import { useT } from '../../i18n/index.jsx'
import { useApp } from '../../state/app.jsx'
import { useIncomes } from '../../hooks/useIncomes.js'
import { deleteIncome, moveItem, saveIncome } from '../../db/queries.js'
import { eurosToCents, formatEuro, monthlyAmount } from '../../utils/formatters.js'
import { CADENCES } from '../../constants.js'
import AmountInput from '../AmountInput.jsx'
import ReorderButtons from '../ReorderButtons.jsx'
import Modal from '../Modal.jsx'
import Section from './Section.jsx'

const FIELD = 'bg-slate-900 rounded-xl px-3 py-3 outline-none focus:ring-2 ring-emerald-500'

function IncomeEditor({ income, onClose }) {
  const t = useT()
  const { reload } = useApp()
  const [name, setName] = useState(income?.name || '')
  const [amount, setAmount] = useState(
    income?.amount != null ? (income.amount / 100).toFixed(2).replace('.', ',') : '',
  )
  const [intervalMonths, setIntervalMonths] = useState(income?.intervalMonths || 1)

  async function save() {
    await saveIncome({
      id: income?.id,
      name: name.trim(),
      amount: eurosToCents(amount),
      active: income?.active ?? true,
      intervalMonths: Number(intervalMonths),
    })
    reload()
    onClose()
  }

  return (
    <Modal title={t('settings.addIncome')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <input className={FIELD} placeholder={t('settings.incomeName')} value={name} onChange={(e) => setName(e.target.value)} />
        <AmountInput
          className={FIELD}
          placeholder={t('settings.incomeAmount')}
          value={amount}
          onChange={setAmount}
        />
        <label className="flex flex-col gap-1">
          <span className="text-sm text-slate-400">{t('settings.recurrenceLabel')}</span>
          <select className={FIELD} value={intervalMonths} onChange={(e) => setIntervalMonths(e.target.value)}>
            {CADENCES.map((n) => (
              <option key={n} value={n}>
                {t('recurrence.' + n)}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl py-3 bg-slate-700">{t('common.cancel')}</button>
          <button onClick={save} className="flex-1 rounded-xl py-3 bg-emerald-600 font-semibold">{t('common.save')}</button>
        </div>
      </div>
    </Modal>
  )
}

export default function IncomesSection() {
  const t = useT()
  const { reload, showToast } = useApp()
  const incomes = useIncomes()
  const [editing, setEditing] = useState(null) // null | 'new' | income

  async function toggle(inc) {
    await saveIncome({ ...inc, active: !inc.active })
    reload()
  }
  async function remove(inc) {
    if (!window.confirm(t('common.deleteConfirm'))) return
    await deleteIncome(inc.id)
    reload()
    showToast(t('toast.removed'))
  }
  async function move(inc, dir) {
    await moveItem('incomes', inc.id, dir)
    reload()
  }

  return (
    <>
      <Section
        title={t('settings.incomes')}
        action={
          <button onClick={() => setEditing('new')} className="text-emerald-400 text-sm">
            + {t('common.add')}
          </button>
        }
      >
        <ul className="flex flex-col rounded-xl overflow-hidden divide-y divide-slate-800 bg-slate-800/40">
          {incomes.map((inc, i) => (
            <li key={inc.id} className="flex items-center gap-3 p-3">
              <ReorderButtons
                onUp={() => move(inc, 'up')}
                onDown={() => move(inc, 'down')}
                isFirst={i === 0}
                isLast={i === incomes.length - 1}
              />
              <button
                onClick={() => toggle(inc)}
                className={`w-10 h-6 rounded-full relative transition shrink-0 ${inc.active ? 'bg-emerald-600' : 'bg-slate-600'}`}
                aria-label="toggle"
              >
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${inc.active ? 'left-[18px]' : 'left-0.5'}`} />
              </button>
              <span className="flex-1 min-w-0">
                <span className={`block truncate ${inc.active ? '' : 'text-slate-500 line-through'}`}>{inc.name || '—'}</span>
                <span className="block text-xs text-slate-500">
                  {t('recurrence.' + (inc.intervalMonths || 1))}
                  {(inc.intervalMonths || 1) > 1 && ` · ${t('settings.perMonthApprox', { amount: formatEuro(monthlyAmount(inc.amount, inc.intervalMonths)) })}`}
                </span>
              </span>
              <span className="font-semibold whitespace-nowrap">{formatEuro(inc.amount)}</span>
              <button onClick={() => setEditing(inc)} className="text-slate-400 px-1" aria-label="edit">✎</button>
              <button onClick={() => remove(inc)} className="text-rose-400 px-1" aria-label="delete">🗑</button>
            </li>
          ))}
          {incomes.length === 0 && <li className="p-3 text-slate-500 text-sm">—</li>}
        </ul>
      </Section>
      {editing && <IncomeEditor income={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}
