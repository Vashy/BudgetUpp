import { useEffect, useMemo, useState } from 'react'
import { getExpenses, searchExpenses } from '../db/queries.js'
import { useApp } from '../state/app.jsx'

// Every expense, in any month, whose note contains `query`, newest first. Rows are read
// once when a search starts (and after each mutation), then filtered in memory per
// keystroke. null while the query is blank or the first read is still pending.
export function useExpenseSearch(query) {
  const { dataVersion } = useApp()
  const active = query.trim() !== ''
  const [all, setAll] = useState(null)

  useEffect(() => {
    if (!active) {
      setAll(null) // rows may change before the next search
      return
    }
    let cancelled = false
    getExpenses().then((list) => {
      if (!cancelled) setAll(list)
    })
    return () => {
      cancelled = true
    }
  }, [active, dataVersion])

  return useMemo(() => (active && all ? searchExpenses(all, query) : null), [active, all, query])
}
