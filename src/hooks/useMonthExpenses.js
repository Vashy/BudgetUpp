import { useEffect, useState } from 'react'
import { getExpensesForMonth } from '../db/queries.js'
import { useApp } from '../state/app.jsx'
import { sumExpenses } from '../utils/formatters.js'

export function useMonthExpenses(year, month) {
  const { dataVersion } = useApp()
  const [expenses, setExpenses] = useState([])

  useEffect(() => {
    let cancelled = false
    getExpensesForMonth(year, month).then((list) => {
      if (!cancelled) setExpenses(list)
    })
    return () => {
      cancelled = true
    }
  }, [year, month, dataVersion])

  const { counted: total, ignored: ignoredTotal } = sumExpenses(expenses)
  return { expenses, total, ignoredTotal }
}
