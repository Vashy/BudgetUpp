import { useEffect, useState } from 'react'
import { getExpensesForMonth, getIncomes, getOverride, getRecurringTemplates } from '../db/queries.js'
import { monthlyAmount } from '../utils/formatters.js'
import { useApp } from '../state/app.jsx'

const EMPTY = {
  loading: true,
  monthlyIncome: 0,
  monthlyFixed: 0,
  derivedBudget: 0,
  monthlyBudget: 0,
  isOverridden: false,
  spentThisMonth: 0,
  remaining: 0,
  hasBudget: false,
  expenses: [],
}

// Cashflow budget for a given year+month. All values are integer cents.
//   monthlyIncome = Σ active income   amount / intervalMonths
//   monthlyFixed  = Σ active recurring amount / intervalMonths
//   monthlyBudget = override(year, month) ?? (monthlyIncome − monthlyFixed)
//   remaining     = monthlyBudget − variable spent this month (ad-hoc expenses only)
export function useBudget(year, month) {
  const { dataVersion } = useApp()
  const [state, setState] = useState(EMPTY)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [incomes, templates, override, expenses] = await Promise.all([
        getIncomes(),
        getRecurringTemplates(),
        getOverride(year, month),
        getExpensesForMonth(year, month),
      ])
      if (cancelled) return
      const monthlyIncome = incomes
        .filter((i) => i.active)
        .reduce((s, i) => s + monthlyAmount(i.amount, i.intervalMonths), 0)
      const monthlyFixed = templates
        .filter((tp) => tp.active)
        .reduce((s, tp) => s + monthlyAmount(tp.amount, tp.intervalMonths), 0)
      const derivedBudget = monthlyIncome - monthlyFixed
      const isOverridden = override != null
      const monthlyBudget = isOverridden ? override : derivedBudget
      const spentThisMonth = expenses.reduce((s, e) => s + e.amount, 0)
      setState({
        loading: false,
        monthlyIncome,
        monthlyFixed,
        derivedBudget,
        monthlyBudget,
        isOverridden,
        spentThisMonth,
        remaining: monthlyBudget - spentThisMonth,
        hasBudget: monthlyIncome > 0 || monthlyFixed > 0 || isOverridden,
        expenses,
      })
    })()
    return () => {
      cancelled = true
    }
  }, [year, month, dataVersion])

  return state
}
