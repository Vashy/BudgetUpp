import { useCategories } from '../hooks/useCategories.js'
import { useT } from '../i18n/index.jsx'
import { formatDate, formatEuro } from '../utils/formatters.js'
import Modal from './Modal.jsx'

export default function ExpenseDetail({ expense, onClose, onEdit, onClone, onDelete }) {
  const t = useT()
  const { map } = useCategories()
  const cat = map[expense.categoryId]

  return (
    <Modal title={t('expenses.detail')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <span className="text-3xl">{cat?.icon || '📦'}</span>
          <div className="flex-1 min-w-0">
            <p className="text-2xl font-bold">{formatEuro(expense.amount)}</p>
            <p className="text-slate-400 text-sm">{cat?.name || '—'}</p>
          </div>
        </div>
        {expense.note && <p className="text-slate-200">{expense.note}</p>}
        <p className="text-slate-400 text-sm">
          {formatDate(expense.date, 'full')}
          {expense.ignored && <span className="text-sky-300"> · {t('expenses.ignored')}</span>}
        </p>

        <div className="flex gap-2 pt-2">
          <button onClick={onEdit} className="flex-1 rounded-xl py-3 bg-slate-700 font-medium">
            {t('common.edit')}
          </button>
          <button onClick={onClone} className="flex-1 rounded-xl py-3 bg-slate-600 font-medium">
            {t('common.clone')}
          </button>
          <button onClick={onDelete} className="flex-1 rounded-xl py-3 bg-rose-600/80 font-medium">
            {t('common.delete')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
