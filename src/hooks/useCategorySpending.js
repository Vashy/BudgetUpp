import { useEffect, useState } from 'react'
import { getCategorySpending } from '../db/queries.js'
import { useApp } from '../state/app.jsx'

// Spending by category for a month, or for a whole year when `month` is null.
// null until the first load; later reloads keep the previous result on screen.
export function useCategorySpending(year, month, includeIgnored) {
  const { dataVersion } = useApp()
  const [spending, setSpending] = useState(null)

  useEffect(() => {
    let cancelled = false
    getCategorySpending(year, month, { includeIgnored }).then((s) => {
      if (!cancelled) setSpending(s)
    })
    return () => {
      cancelled = true
    }
  }, [year, month, includeIgnored, dataVersion])

  return spending
}
