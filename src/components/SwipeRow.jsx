import { useRef, useState } from 'react'

// Dependency-free horizontal swipe. Swipe left past threshold → onDelete; right → onClone.
// Below threshold snaps back. Action hints sit behind the sliding content.
const THRESHOLD = 80

export default function SwipeRow({ onDelete, onClone, deleteLabel, cloneLabel, children }) {
  const [dx, setDx] = useState(0)
  const [dragging, setDragging] = useState(false)
  const startX = useRef(null)

  function start(e) {
    startX.current = e.touches[0].clientX
    setDragging(true)
  }
  function move(e) {
    if (startX.current == null) return
    setDx(e.touches[0].clientX - startX.current)
  }
  function end() {
    if (dx <= -THRESHOLD) onDelete?.()
    else if (dx >= THRESHOLD) onClone?.()
    setDx(0)
    setDragging(false)
    startX.current = null
  }

  return (
    <div className="relative overflow-hidden">
      <div className="absolute inset-0 flex items-center justify-between px-4 text-sm font-medium">
        <span className="text-sky-300">{cloneLabel}</span>
        <span className="text-rose-300">{deleteLabel}</span>
      </div>
      <div
        className="relative bg-slate-900"
        style={{ transform: `translateX(${dx}px)`, transition: dragging ? 'none' : 'transform 0.2s ease' }}
        onTouchStart={start}
        onTouchMove={move}
        onTouchEnd={end}
      >
        {children}
      </div>
    </div>
  )
}
