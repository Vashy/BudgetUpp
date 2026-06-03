export default function Toast({ message }) {
  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-24 z-[60] px-4 py-2 rounded-full bg-slate-100 text-slate-900 text-sm font-medium shadow-lg">
      {message}
    </div>
  )
}
