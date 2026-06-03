import { useEffect, useState } from 'react'
import { getIncomes } from '../db/queries.js'
import { useApp } from '../state/app.jsx'

export function useIncomes() {
  const { dataVersion } = useApp()
  const [incomes, setIncomes] = useState([])
  useEffect(() => {
    let cancelled = false
    getIncomes().then((list) => {
      if (!cancelled) setIncomes(list)
    })
    return () => {
      cancelled = true
    }
  }, [dataVersion])
  return incomes
}
