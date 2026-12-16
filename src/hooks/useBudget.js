import { useEffect, useState } from 'react'
import { getExpensesForMonth, getIncomes, getLock, getOverride, getRecurringTemplates } from '../db/queries.js'
import { monthlyAmount, sumExpenses } from '../utils/formatters.js'
import { useApp } from '../state/app.jsx'

const EMPTY = {
  loading: true,
  monthlyIncome: 0,
  monthlyFixed: 0,
  derivedBudget: 0,
  monthlyBudget: 0,
  isOverridden: false,
  spentThisMonth: 0,
  ignoredThisMonth: 0,
  remaining: 0,
  hasBudget: false,
  expenses: [],
  lock: null,
}

// Cashflow budget for a given year+month. All values are integer cents.
//   monthlyIncome = Σ active income   amount / intervalMonths
//   monthlyFixed  = Σ active recurring amount / intervalMonths
//   monthlyBudget = override(year, month) ?? (monthlyIncome − monthlyFixed)
//   remaining     = monthlyBudget − variable spent this month (ad-hoc expenses only,
//                   excluding those marked `ignored`)
// A locked month takes income/fixed/budget from its snapshot (month_locks) instead of
// the live rows; expenses are always live.
export function useBudget(year, month) {
  const { dataVersion } = useApp()
  const [state, setState] = useState(EMPTY)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [incomes, templates, override, expenses, lock] = await Promise.all([
        getIncomes(),
        getRecurringTemplates(),
        getOverride(year, month),
        getExpensesForMonth(year, month),
        getLock(year, month),
      ])
      if (cancelled) return
      let monthlyIncome, monthlyFixed, derivedBudget, isOverridden, monthlyBudget
      if (lock) {
        ;({ monthlyIncome, monthlyFixed, derivedBudget, monthlyBudget } = lock)
        isOverridden = lock.override != null
      } else {
        monthlyIncome = incomes
          .filter((i) => i.active)
          .reduce((s, i) => s + monthlyAmount(i.amount, i.intervalMonths), 0)
        monthlyFixed = templates
          .filter((tp) => tp.active)
          .reduce((s, tp) => s + monthlyAmount(tp.amount, tp.intervalMonths), 0)
        derivedBudget = monthlyIncome - monthlyFixed
        isOverridden = override != null
        monthlyBudget = isOverridden ? override : derivedBudget
      }
      const { counted: spentThisMonth, ignored: ignoredThisMonth } = sumExpenses(expenses)
      setState({
        loading: false,
        monthlyIncome,
        monthlyFixed,
        derivedBudget,
        monthlyBudget,
        isOverridden,
        spentThisMonth,
        ignoredThisMonth,
        remaining: monthlyBudget - spentThisMonth,
        hasBudget: monthlyIncome > 0 || monthlyFixed > 0 || isOverridden,
        expenses,
        lock,
      })
    })()
    return () => {
      cancelled = true
    }
  }, [year, month, dataVersion])

  return state
}
