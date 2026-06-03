import { useState } from 'react'
import { useT } from '../../i18n/index.jsx'
import { useApp } from '../../state/app.jsx'
import { useRecurringTemplates } from '../../hooks/useRecurringTemplates.js'
import { useCategories } from '../../hooks/useCategories.js'
import { deleteRecurringTemplate, materializeDueRecurring, saveRecurringTemplate } from '../../db/queries.js'
import { eurosToCents, formatDate, formatEuro } from '../../utils/formatters.js'
import Modal from '../Modal.jsx'
import Section from './Section.jsx'

const INTERVALS = [4, 8, 52, 104]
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
  const [intervalWeeks, setIntervalWeeks] = useState(template?.intervalWeeks || 4)
  const [active, setActive] = useState(template?.active ?? true)

  async function save() {
    await saveRecurringTemplate({
      id: template?.id,
      amount: eurosToCents(amount),
      categoryId,
      note: note.trim(),
      intervalWeeks: Number(intervalWeeks),
      active,
      anchorDate: template?.anchorDate,
      nextDueDate: template?.nextDueDate,
    })
    reload()
    onClose()
  }

  return (
    <Modal title={t('settings.addRecurring')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <input className={FIELD} inputMode="decimal" placeholder={t('form.amount')} value={amount} onChange={(e) => setAmount(e.target.value)} />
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
          <select className={FIELD} value={intervalWeeks} onChange={(e) => setIntervalWeeks(e.target.value)}>
            {INTERVALS.map((w) => (
              <option key={w} value={w}>
                {t('recurrence.' + w)}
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
  const { reload, showToast } = useApp()
  const templates = useRecurringTemplates()
  const { map } = useCategories()
  const [editing, setEditing] = useState(null)

  async function confirmDue() {
    const n = await materializeDueRecurring()
    reload()
    showToast(t('toast.recurringAdded', { count: n }))
  }
  async function toggle(tp) {
    await saveRecurringTemplate({ ...tp, active: !tp.active })
    reload()
  }
  async function remove(tp) {
    if (!window.confirm(t('common.deleteConfirm'))) return
    await deleteRecurringTemplate(tp.id)
    reload()
    showToast(t('toast.removed'))
  }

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
        <button onClick={confirmDue} className="rounded-xl py-2.5 bg-indigo-600/80 font-medium text-sm">
          {t('settings.confirmRecurring')}
        </button>
        <ul className="flex flex-col rounded-xl overflow-hidden divide-y divide-slate-800 bg-slate-800/40">
          {templates.map((tp) => {
            const cat = map[tp.categoryId]
            return (
              <li key={tp.id} className="flex items-center gap-3 p-3">
                <button
                  onClick={() => toggle(tp)}
                  className={`w-10 h-6 rounded-full relative transition shrink-0 ${tp.active ? 'bg-emerald-600' : 'bg-slate-600'}`}
                  aria-label="toggle"
                >
                  <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${tp.active ? 'left-[18px]' : 'left-0.5'}`} />
                </button>
                <span className="text-lg shrink-0">{cat?.icon || '📦'}</span>
                <span className="flex-1 min-w-0">
                  <span className="block truncate">{tp.note || cat?.name || '—'}</span>
                  <span className="block text-xs text-slate-500">
                    {t('recurrence.' + tp.intervalWeeks)} · {t('settings.nextDue', { date: formatDate(tp.nextDueDate) })}
                  </span>
                </span>
                <span className="font-semibold whitespace-nowrap">{formatEuro(tp.amount)}</span>
                <button onClick={() => setEditing(tp)} className="text-slate-400 px-1" aria-label="edit">✎</button>
                <button onClick={() => remove(tp)} className="text-rose-400 px-1" aria-label="delete">🗑</button>
              </li>
            )
          })}
          {templates.length === 0 && <li className="p-3 text-slate-500 text-sm">—</li>}
        </ul>
      </Section>
      {editing && <RecurringEditor template={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}
