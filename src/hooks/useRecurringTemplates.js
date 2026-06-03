import { useEffect, useState } from 'react'
import { getRecurringTemplates } from '../db/queries.js'
import { useApp } from '../state/app.jsx'

export function useRecurringTemplates() {
  const { dataVersion } = useApp()
  const [templates, setTemplates] = useState([])
  useEffect(() => {
    let cancelled = false
    getRecurringTemplates().then((list) => {
      if (!cancelled) setTemplates(list)
    })
    return () => {
      cancelled = true
    }
  }, [dataVersion])
  return templates
}
