import { useEffect, useState } from 'react'
import { getCategoryDetail } from '../db/queries.js'
import { useApp } from '../state/app.jsx'

// Expenses and recurring costs behind one category's spending, for a month or, when
// `month` is null, a whole year. null until the first load; reloads keep the old result.
export function useCategoryDetail(categoryId, year, month, includeIgnored) {
  const { dataVersion } = useApp()
  const [detail, setDetail] = useState(null)

  useEffect(() => {
    let cancelled = false
    getCategoryDetail(categoryId, year, month, { includeIgnored }).then((d) => {
      if (!cancelled) setDetail(d)
    })
    return () => {
      cancelled = true
    }
  }, [categoryId, year, month, includeIgnored, dataVersion])

  return detail
}
