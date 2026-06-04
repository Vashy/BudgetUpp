// Compact up/down reorder control — stacked chevrons sized for touch, ends disabled.
export default function ReorderButtons({ onUp, onDown, isFirst, isLast }) {
  return (
    <span className="flex flex-col items-center leading-none text-slate-300 shrink-0 -my-1">
      <button onClick={onUp} disabled={isFirst} className="px-2 py-1.5 text-xl disabled:opacity-20" aria-label="Sposta su">
        ▲
      </button>
      <button onClick={onDown} disabled={isLast} className="px-2 py-1.5 text-xl disabled:opacity-20" aria-label="Sposta giù">
        ▼
      </button>
    </span>
  )
}
