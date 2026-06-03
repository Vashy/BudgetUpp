import { useEffect, useState } from 'react'
import { getRecurringTemplates } from '../db/queries.js'
import { todayLocale } from '../utils/formatters.js'
import { useApp } from '../state/app.jsx'

// Count of active recurring templates that are due (today >= nextDueDate).
export function useRecurringDue() {
  const { dataVersion } = useApp()
  const [count, setCount] = useState(0)

  useEffect(() => {
    let cancelled = false
    getRecurringTemplates().then((tpls) => {
      if (cancelled) return
      const today = todayLocale()
      setCount(tpls.filter((tp) => tp.active && today >= tp.nextDueDate).length)
    })
    return () => {
      cancelled = true
    }
  }, [dataVersion])

  return count
}
