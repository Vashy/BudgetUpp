// Full-width switch row: label (plus optional hint) on the left, switch on the right.
export default function ToggleRow({ label, hint, checked, onChange, className = 'bg-slate-900' }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-3 text-left ${className}`}
    >
      <span className="min-w-0">
        <span className="block text-sm">{label}</span>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
      <span className={`w-10 h-6 rounded-full relative transition shrink-0 ${checked ? 'bg-emerald-600' : 'bg-slate-600'}`}>
        <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${checked ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
    </button>
  )
}
