import { useEffect, useRef } from 'react'

// Calls `onClose` when the user asks to go back (Android back gesture or button, Esc on
// desktop) while the component is mounted. If several are mounted, only the one opened last
// gets the request. Without CloseWatcher support nothing happens, and back leaves the app.
export function useCloseRequest(onClose) {
  const latest = useRef(onClose)
  latest.current = onClose

  useEffect(() => {
    if (!('CloseWatcher' in window)) return
    const watcher = new CloseWatcher()
    watcher.onclose = () => latest.current()
    return () => watcher.destroy()
  }, [])
}
