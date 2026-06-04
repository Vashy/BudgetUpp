import { useT } from '../i18n/index.jsx'
import Modal from './Modal.jsx'

// Shared "tap an item" sheet for Settings lists: shows the item and offers
// Modifica / Clona / Elimina, plus an optional Attiva toggle (when `active` is passed).
export default function ItemDetailModal({
  title,
  icon,
  primary,
  secondary,
  note,
  active,
  onToggle,
  onEdit,
  onClone,
  onDelete,
  onClose,
}) {
  const t = useT()
  return (
    <Modal title={title} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          {icon != null && <span className="text-3xl shrink-0">{icon}</span>}
          <div className="flex-1 min-w-0">
            <p className="text-xl font-bold truncate">{primary}</p>
            {secondary && <p className="text-slate-400 text-sm">{secondary}</p>}
          </div>
        </div>
        {note && <p className="text-slate-200">{note}</p>}

        {active !== undefined && (
          <div className="flex items-center justify-between bg-slate-900 rounded-xl px-3 py-3">
            <span className="text-sm">{t('settings.active')}</span>
            <button
              onClick={onToggle}
              className={`w-10 h-6 rounded-full relative transition shrink-0 ${active ? 'bg-emerald-600' : 'bg-slate-600'}`}
              aria-label="toggle"
            >
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${active ? 'left-[18px]' : 'left-0.5'}`} />
            </button>
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button onClick={onEdit} className="flex-1 rounded-xl py-3 bg-slate-700 font-medium">{t('common.edit')}</button>
          <button onClick={onClone} className="flex-1 rounded-xl py-3 bg-slate-600 font-medium">{t('common.clone')}</button>
          <button onClick={onDelete} className="flex-1 rounded-xl py-3 bg-rose-600/80 font-medium">{t('common.delete')}</button>
        </div>
      </div>
    </Modal>
  )
}
