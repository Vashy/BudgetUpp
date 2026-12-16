import { useEffect, useState } from 'react'
import { saveExpense } from '../db/queries.js'
import { useCategories } from '../hooks/useCategories.js'
import { useApp } from '../state/app.jsx'
import { useT } from '../i18n/index.jsx'
import { eurosToCents, todayLocale, timeLocale, composeTimestamp } from '../utils/formatters.js'
import AmountInput from './AmountInput.jsx'
import Modal from './Modal.jsx'

// Add / edit / clone an expense. prefill.id present ⇒ editing; otherwise a new row.
export default function ExpenseForm({ prefill = {} }) {
  const t = useT()
  const { categories } = useCategories()
  const { reload, showToast, closeExpenseForm, openExpenseForm } = useApp()
  const isEdit = !!prefill.id

  const [amount, setAmount] = useState(
    prefill.amount != null ? (prefill.amount / 100).toFixed(2).replace('.', ',') : '',
  )
  const [categoryId, setCategoryId] = useState(prefill.categoryId || '')
  const [date, setDate] = useState(prefill.date || todayLocale())
  // Time-of-day: from the existing entry's instant when editing, otherwise now. Drives the
  // createdAt ordering key so retroactive entries sort correctly within their day.
  const editTime = prefill.createdAt ? timeLocale(new Date(prefill.createdAt)) : ''
  const [time, setTime] = useState(editTime || timeLocale())
  const [note, setNote] = useState(prefill.note || '')
  const [ignored, setIgnored] = useState(!!prefill.ignored)
  const [error, setError] = useState('')

  // Default the category once the list has loaded.
  useEffect(() => {
    if (!categoryId && categories.length) setCategoryId(categories[0].id)
  }, [categories, categoryId])

  async function persist() {
    const cents = eurosToCents(amount)
    if (cents <= 0) {
      setError(t('form.amountRequired'))
      return null
    }
    // Keep the original instant on an edit that left day & time untouched; otherwise (new
    // entry, or retroactive day/time change) build a fresh ordering key from the chosen values.
    const unchanged = isEdit && date === prefill.date && time === editTime
    const createdAt = unchanged ? prefill.createdAt : composeTimestamp(date, time)
    return saveExpense({
      id: prefill.id,
      date,
      amount: cents,
      categoryId: categoryId || undefined,
      note: note.trim(),
      recurringId: prefill.recurringId ?? null,
      ignored,
      createdAt,
    })
  }

  async function handleSave() {
    const saved = await persist()
    if (!saved) return
    reload()
    showToast(t('toast.saved'))
    closeExpenseForm()
  }

  // Save the current entry, then reopen the form prefilled for a fresh one (date resets to
  // today, and the copy counts toward the budget even if this one is ignored).
  async function handleSaveAndClone() {
    const saved = await persist()
    if (!saved) return
    reload()
    showToast(t('toast.saved'))
    openExpenseForm({ amount: saved.amount, categoryId: saved.categoryId, note: saved.note })
  }

  const field = 'bg-slate-900 rounded-xl px-3 py-3 outline-none focus:ring-2 ring-emerald-500'

  return (
    <Modal title={isEdit ? t('form.editTitle') : t('form.addTitle')} onClose={closeExpenseForm}>
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-slate-400">{t('form.amount')}</span>
          <AmountInput
            autoFocus
            value={amount}
            onChange={(v) => {
              setAmount(v)
              setError('')
            }}
            placeholder="0,00"
            className={`${field} text-lg`}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm text-slate-400">{t('form.category')}</span>
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={field}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
        </label>

        <div className="flex gap-2">
          <label className="flex flex-col gap-1 flex-1">
            <span className="text-sm text-slate-400">{t('form.date')}</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm text-slate-400">{t('form.time')}</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={field} />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-sm text-slate-400">{t('form.note')}</span>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('form.notePlaceholder')}
            className={field}
          />
        </label>

        <button
          type="button"
          role="switch"
          aria-checked={ignored}
          onClick={() => setIgnored((v) => !v)}
          className="flex items-center justify-between gap-3 bg-slate-900 rounded-xl px-3 py-3 text-left"
        >
          <span className="min-w-0">
            <span className="block text-sm">{t('form.ignored')}</span>
            <span className="block text-xs text-slate-500">{t('form.ignoredHint')}</span>
          </span>
          <span className={`w-10 h-6 rounded-full relative transition shrink-0 ${ignored ? 'bg-emerald-600' : 'bg-slate-600'}`}>
            <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${ignored ? 'left-[18px]' : 'left-0.5'}`} />
          </span>
        </button>

        {error && <p className="text-rose-400 text-sm">{error}</p>}

        <div className="flex gap-2 pt-2">
          <button onClick={closeExpenseForm} className="flex-1 rounded-xl py-3 bg-slate-700 font-medium">
            {t('common.cancel')}
          </button>
          <button onClick={handleSaveAndClone} className="flex-1 rounded-xl py-3 bg-slate-600 font-medium text-sm">
            {t('common.saveAndClone')}
          </button>
          <button onClick={handleSave} className="flex-1 rounded-xl py-3 bg-emerald-600 font-semibold">
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
