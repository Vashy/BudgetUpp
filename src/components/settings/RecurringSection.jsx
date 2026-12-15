import { useState } from 'react'
import { useT } from '../../i18n/index.jsx'
import { useApp } from '../../state/app.jsx'
import { useRecurringTemplates } from '../../hooks/useRecurringTemplates.js'
import { useCategories } from '../../hooks/useCategories.js'
import { deleteRecurringTemplate, moveItem, saveRecurringTemplate } from '../../db/queries.js'
import { eurosToCents, formatEuro, monthlyAmount } from '../../utils/formatters.js'
import { CADENCES } from '../../constants.js'
import AmountInput from '../AmountInput.jsx'
import ReorderButtons from '../ReorderButtons.jsx'
import ItemDetailModal from '../ItemDetailModal.jsx'
import Modal from '../Modal.jsx'
import Section from './Section.jsx'

const FIELD = 'bg-slate-900 rounded-xl px-3 py-3 outline-none focus:ring-2 ring-emerald-500'

function RecurringEditor({ template, onClose }) {
  const t = useT()
  const { reload } = useApp()
  const { categories } = useCategories()
  const [amount, setAmount] = useState(
    template?.amount != null ? (template.amount / 100).toFixed(2).replace('.', ',') : '',
  )
  const [categoryId, setCategoryId] = useState(template?.categoryId || categories[0]?.id || 'altro')
  const [note, setNote] = useState(template?.note || '')
  const [intervalMonths, setIntervalMonths] = useState(template?.intervalMonths || 1)
  const [active, setActive] = useState(template?.active ?? true)

  async function save() {
    await saveRecurringTemplate({
      id: template?.id,
      amount: eurosToCents(amount),
      categoryId,
      note: note.trim(),
      intervalMonths: Number(intervalMonths),
      active,
    })
    reload()
    onClose()
  }

  return (
    <Modal title={template?.id ? t('settings.editRecurring') : t('settings.addRecurring')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <AmountInput className={FIELD} placeholder={t('form.amount')} value={amount} onChange={setAmount} />
        <select className={FIELD} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.name}
            </option>
          ))}
        </select>
        <input className={FIELD} placeholder={t('form.note')} value={note} onChange={(e) => setNote(e.target.value)} />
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
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          <span className="text-sm">{t('settings.active')}</span>
        </label>
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl py-3 bg-slate-700">{t('common.cancel')}</button>
          <button onClick={save} className="flex-1 rounded-xl py-3 bg-emerald-600 font-semibold">{t('common.save')}</button>
        </div>
      </div>
    </Modal>
  )
}

export default function RecurringSection() {
  const t = useT()
  const { reload, showToast, askConfirm } = useApp()
  const templates = useRecurringTemplates()
  const { map } = useCategories()
  const [editing, setEditing] = useState(null)
  const [detail, setDetail] = useState(null)

  async function move(tp, dir) {
    await moveItem('recurring_templates', tp.id, dir)
    reload()
  }
  async function toggleDetail() {
    const updated = { ...detail, active: !detail.active }
    await saveRecurringTemplate(updated)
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
    await deleteRecurringTemplate(detail.id)
    reload()
    showToast(t('toast.removed'))
    setDetail(null)
  }

  const detailCat = detail ? map[detail.categoryId] : null
  const detailMonths = detail ? detail.intervalMonths || 1 : 1
  const detailSecondary = detail
    ? `${formatEuro(detail.amount)} · ${t('recurrence.' + detailMonths)}${
        detailMonths > 1 ? ` · ${t('settings.perMonthApprox', { amount: formatEuro(monthlyAmount(detail.amount, detailMonths)) })}` : ''
      }`
    : ''

  return (
    <>
      <Section
        title={t('settings.recurring')}
        action={
          <button onClick={() => setEditing('new')} className="text-emerald-400 text-sm">
            + {t('common.add')}
          </button>
        }
      >
        <ul className="flex flex-col rounded-xl overflow-hidden divide-y divide-slate-800 bg-slate-800/40">
          {templates.map((tp, i) => {
            const cat = map[tp.categoryId]
            const months = tp.intervalMonths || 1
            return (
              <li key={tp.id} className="flex items-center gap-2 p-3">
                <ReorderButtons onUp={() => move(tp, 'up')} onDown={() => move(tp, 'down')} isFirst={i === 0} isLast={i === templates.length - 1} />
                <button onClick={() => setDetail(tp)} className="flex-1 flex items-center gap-3 min-w-0 text-left">
                  <span className="text-lg shrink-0">{cat?.icon || '📦'}</span>
                  <span className="flex-1 min-w-0">
                    <span className={`block truncate ${tp.active ? '' : 'text-slate-500 line-through'}`}>{tp.note || cat?.name || '—'}</span>
                    <span className="block text-xs text-slate-500">
                      {t('recurrence.' + months)}
                      {months > 1 && ` · ${t('settings.perMonthApprox', { amount: formatEuro(monthlyAmount(tp.amount, months)) })}`}
                    </span>
                  </span>
                  <span className="font-semibold whitespace-nowrap">{formatEuro(tp.amount)}</span>
                </button>
              </li>
            )
          })}
          {templates.length === 0 && <li className="p-3 text-slate-500 text-sm">—</li>}
        </ul>
      </Section>

      {editing && <RecurringEditor template={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {detail && (
        <ItemDetailModal
          title={t('settings.recurringDetail')}
          icon={detailCat?.icon || '📦'}
          primary={detail.note || detailCat?.name || '—'}
          secondary={detailSecondary}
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
