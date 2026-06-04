// Compact up/down reorder control — two stacked chevrons, ends disabled.
export default function ReorderButtons({ onUp, onDown, isFirst, isLast }) {
  return (
    <span className="flex flex-col leading-none text-slate-400 shrink-0">
      <button onClick={onUp} disabled={isFirst} className="px-1 text-[11px] disabled:opacity-20" aria-label="Sposta su">
        ▲
      </button>
      <button onClick={onDown} disabled={isLast} className="px-1 text-[11px] disabled:opacity-20" aria-label="Sposta giù">
        ▼
      </button>
    </span>
  )
}
