import { useEffect, useState } from 'react'
import { saveExpense } from '../db/queries.js'
import { useCategories } from '../hooks/useCategories.js'
import { useApp } from '../state/app.jsx'
import { useT } from '../i18n/index.jsx'
import { eurosToCents, todayLocale } from '../utils/formatters.js'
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
  const [note, setNote] = useState(prefill.note || '')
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
    return saveExpense({
      id: prefill.id,
      date,
      amount: cents,
      categoryId: categoryId || undefined,
      note: note.trim(),
      recurringId: prefill.recurringId ?? null,
    })
  }

  async function handleSave() {
    const saved = await persist()
    if (!saved) return
    reload()
    showToast(t('toast.saved'))
    closeExpenseForm()
  }

  // Save the current entry, then reopen the form prefilled for a fresh one (date resets to today).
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
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value)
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

        <label className="flex flex-col gap-1">
          <span className="text-sm text-slate-400">{t('form.date')}</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
        </label>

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
