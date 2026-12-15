import { useT } from '../i18n/index.jsx'
import Modal from './Modal.jsx'

// In-app yes/no prompt, opened through useApp().askConfirm (never window.confirm: it can't
// be styled and shows the site origin in the installed PWA). Sits above other modals, so
// it works when opened from a detail sheet. Backdrop tap = cancel.
export default function ConfirmDialog({ message, confirmLabel, danger, onSettle }) {
  const t = useT()
  return (
    <Modal onClose={() => onSettle(false)} layer="z-[55]">
      <p className="mb-5 text-slate-200">{message}</p>
      <div className="flex gap-2">
        <button onClick={() => onSettle(false)} className="flex-1 rounded-xl py-3 bg-slate-700 font-medium">
          {t('common.cancel')}
        </button>
        <button
          onClick={() => onSettle(true)}
          className={`flex-1 rounded-xl py-3 font-semibold ${danger ? 'bg-rose-600' : 'bg-emerald-600'}`}
        >
          {confirmLabel || t('common.confirm')}
        </button>
      </div>
    </Modal>
  )
}
