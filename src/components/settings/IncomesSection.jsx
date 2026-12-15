import { useState } from 'react'
import { useT } from '../../i18n/index.jsx'
import { useApp } from '../../state/app.jsx'
import { useIncomes } from '../../hooks/useIncomes.js'
import { deleteIncome, moveItem, saveIncome } from '../../db/queries.js'
import { eurosToCents, formatEuro, monthlyAmount } from '../../utils/formatters.js'
import { CADENCES } from '../../constants.js'
import AmountInput from '../AmountInput.jsx'
import ReorderButtons from '../ReorderButtons.jsx'
import ItemDetailModal from '../ItemDetailModal.jsx'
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
    <Modal title={income?.id ? t('settings.editIncome') : t('settings.addIncome')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <input className={FIELD} placeholder={t('settings.incomeName')} value={name} onChange={(e) => setName(e.target.value)} />
        <AmountInput className={FIELD} placeholder={t('settings.incomeAmount')} value={amount} onChange={setAmount} />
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
  const { reload, showToast, askConfirm } = useApp()
  const incomes = useIncomes()
  const [editing, setEditing] = useState(null) // null | 'new' | income (edit/clone)
  const [detail, setDetail] = useState(null)

  async function move(inc, dir) {
    await moveItem('incomes', inc.id, dir)
    reload()
  }
  async function toggleDetail() {
    const updated = { ...detail, active: !detail.active }
    await saveIncome(updated)
    setDetail(updated)
    reload()
  }
  function editFromDetail() {
    setEditing(detail)
    setDetail(null)
  }
  function cloneFromDetail() {
    const { id, order, ...rest } = detail
    setEditing(rest)
    setDetail(null)
  }
  async function removeFromDetail() {
    if (!(await askConfirm(t('common.deleteConfirm'), { confirmLabel: t('common.delete'), danger: true }))) return
    await deleteIncome(detail.id)
    reload()
    showToast(t('toast.removed'))
    setDetail(null)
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
          {incomes.map((inc, i) => {
            const months = inc.intervalMonths || 1
            return (
              <li key={inc.id} className="flex items-center gap-2 p-3">
                <ReorderButtons onUp={() => move(inc, 'up')} onDown={() => move(inc, 'down')} isFirst={i === 0} isLast={i === incomes.length - 1} />
                <button onClick={() => setDetail(inc)} className="flex-1 flex items-center gap-3 min-w-0 text-left">
                  <span className="flex-1 min-w-0">
                    <span className={`block truncate ${inc.active ? '' : 'text-slate-500 line-through'}`}>{inc.name || '—'}</span>
                    <span className="block text-xs text-slate-500">
                      {t('recurrence.' + months)}
                      {months > 1 && ` · ${t('settings.perMonthApprox', { amount: formatEuro(monthlyAmount(inc.amount, months)) })}`}
                    </span>
                  </span>
                  <span className="font-semibold whitespace-nowrap">{formatEuro(inc.amount)}</span>
                </button>
              </li>
            )
          })}
          {incomes.length === 0 && <li className="p-3 text-slate-500 text-sm">—</li>}
        </ul>
      </Section>

      {editing && <IncomeEditor income={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {detail && (
        <ItemDetailModal
          title={t('settings.incomeDetail')}
          primary={detail.name || '—'}
          secondary={`${formatEuro(detail.amount)} · ${t('recurrence.' + (detail.intervalMonths || 1))}`}
          active={detail.active}
          onToggle={toggleDetail}
          onEdit={editFromDetail}
          onClone={cloneFromDetail}
          onDelete={removeFromDetail}
          onClose={() => setDetail(null)}
        />
      )}
    </>
  )
}
