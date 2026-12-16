import { useT } from '../i18n/index.jsx'
import { formatDate, formatEuro } from '../utils/formatters.js'
import SwipeRow from './SwipeRow.jsx'

// One expense in the Expenses screen: tap opens it, swipe left deletes, swipe right clones.
export default function ExpenseRow({ expense: e, category: cat, onOpen, onDelete, onClone }) {
  const t = useT()
  return (
    <SwipeRow onDelete={onDelete} onClone={onClone} deleteLabel={t('common.delete')} cloneLabel={t('common.clone')}>
      <button onClick={onOpen} className="w-full flex items-center gap-3 p-3 text-left">
        <span
          className="w-9 h-9 rounded-full flex items-center justify-center text-lg shrink-0"
          style={{ backgroundColor: (cat?.color || '#64748b') + '33' }}
        >
          {cat?.icon || '📦'}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block truncate">{e.note || cat?.name || '—'}</span>
          <span className="block text-xs text-slate-500">
            {formatDate(e.date)}
            {e.ignored && <span className="text-sky-300"> · {t('expenses.ignored')}</span>}
          </span>
        </span>
        <span className={`font-semibold whitespace-nowrap ${e.ignored ? 'text-slate-500' : ''}`}>{formatEuro(e.amount)}</span>
      </button>
    </SwipeRow>
  )
}
