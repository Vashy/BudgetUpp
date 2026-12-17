import { useCloseRequest } from '../hooks/useCloseRequest.js'

// Mobile-first modal: bottom sheet on phones, centered card on wider screens.
// Closed by a backdrop tap or a back gesture.
// `layer` = z-index class, raised only for dialogs that must cover other modals.
export default function Modal({ title, onClose, children, layer = 'z-50' }) {
  useCloseRequest(onClose)

  return (
    <div className={`fixed inset-0 ${layer} flex items-end sm:items-center justify-center`}>
      <button aria-label="close" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-slate-800 rounded-t-2xl sm:rounded-2xl shadow-xl">
        <div className="p-5">
          {title && <h2 className="text-lg font-semibold mb-4">{title}</h2>}
          {children}
        </div>
      </div>
    </div>
  )
}
