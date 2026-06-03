export default function Section({ title, action, children }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-slate-200">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
