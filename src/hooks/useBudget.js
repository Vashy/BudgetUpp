import { useEffect, useState } from 'react'
import { getExpensesForMonth, getIncomes, getOverride, getSetting } from '../db/queries.js'
import { useApp } from '../state/app.jsx'

const EMPTY = {
  loading: true,
  totalIncome: 0,
  monthlyLimit: 0,
  spentThisMonth: 0,
  remaining: 0,
  hasBudget: false,
  expenses: [],
}

// Core budget math for a given year+month. All values are integer cents.
//   monthlyLimit = override(year, month) ?? annualLimit / 12
//   remaining    = monthlyLimit - spentThisMonth
export function useBudget(year, month) {
  const { dataVersion } = useApp()
  const [state, setState] = useState(EMPTY)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [incomes, annualLimit, override, expenses] = await Promise.all([
        getIncomes(),
        getSetting('pref.annualLimit', 0),
        getOverride(year, month),
        getExpensesForMonth(year, month),
      ])
      if (cancelled) return
      const totalIncome = incomes.filter((i) => i.active).reduce((s, i) => s + i.amount, 0)
      const monthlyLimit = override ?? Math.round((annualLimit || 0) / 12)
      const spentThisMonth = expenses.reduce((s, e) => s + e.amount, 0)
      setState({
        loading: false,
        totalIncome,
        monthlyLimit,
        spentThisMonth,
        remaining: monthlyLimit - spentThisMonth,
        hasBudget: (override ?? annualLimit ?? 0) > 0,
        expenses,
      })
    })()
    return () => {
      cancelled = true
    }
  }, [year, month, dataVersion])

  return state
}
