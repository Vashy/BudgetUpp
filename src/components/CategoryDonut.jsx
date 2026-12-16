// Dependency-free SVG donut. Slices are dashed circle strokes rather than arc paths, so a
// single 100% slice still draws. `rows` come from getCategorySpending (largest first).
// Category colors are user data and can be close or identical, so slices also carry the
// category icon, and the list next to the chart repeats every value.
const R = 40
const WIDTH = 15
const C = 2 * Math.PI * R
const GAP = 0.8 // ≈ 2px at the rendered size
const ICON_MIN_SHARE = 0.06 // below this the icon would not fit in the slice

export default function CategoryDonut({ rows, selectedId, onSelect, label, children }) {
  let start = 0
  const slices = rows.map((row) => {
    const slice = { row, start }
    start += row.share
    return slice
  })
  const gap = rows.length > 1 ? GAP : 0

  return (
    <div className="relative w-60 h-60 mx-auto">
      <svg viewBox="0 0 100 100" className="w-full h-full" role="img" aria-label={label}>
        <g transform="rotate(-90 50 50)">
          {slices.map(({ row, start: s }) => {
            const len = Math.max(row.share * C - gap, 0.4)
            return (
              <circle
                key={row.id}
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke={row.color}
                strokeWidth={WIDTH}
                strokeDasharray={`${len} ${C - len}`}
                strokeDashoffset={-(s * C + gap / 2)}
                opacity={selectedId && selectedId !== row.id ? 0.3 : 1}
                className="cursor-pointer transition-opacity"
                onClick={() => onSelect(row.id)}
              />
            )
          })}
        </g>
        {slices
          .filter(({ row }) => row.share >= ICON_MIN_SHARE)
          .map(({ row, start: s }) => {
            const a = (s + row.share / 2) * 2 * Math.PI - Math.PI / 2
            return (
              <text
                key={row.id}
                x={50 + R * Math.cos(a)}
                y={50 + R * Math.sin(a)}
                fontSize="7"
                textAnchor="middle"
                dominantBaseline="central"
                pointerEvents="none"
                opacity={selectedId && selectedId !== row.id ? 0.3 : 1}
              >
                {row.icon}
              </text>
            )
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-12 pointer-events-none">
        {children}
      </div>
    </div>
  )
}
