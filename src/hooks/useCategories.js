import { useEffect, useState } from 'react'
import { getCategories } from '../db/queries.js'
import { useApp } from '../state/app.jsx'

export function useCategories() {
  const { dataVersion } = useApp()
  const [categories, setCategories] = useState([])
  const [map, setMap] = useState({})

  useEffect(() => {
    let cancelled = false
    getCategories().then((list) => {
      if (cancelled) return
      setCategories(list)
      setMap(Object.fromEntries(list.map((c) => [c.id, c])))
    })
    return () => {
      cancelled = true
    }
  }, [dataVersion])

  return { categories, map }
}
