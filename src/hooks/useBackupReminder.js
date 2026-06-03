import { useEffect, useState } from 'react'
import { checkBackupReminder } from '../db/backup.js'
import { useApp } from '../state/app.jsx'

export function useBackupReminder() {
  const { dataVersion } = useApp()
  const [info, setInfo] = useState(null)
  useEffect(() => {
    let cancelled = false
    checkBackupReminder().then((r) => {
      if (!cancelled) setInfo(r)
    })
    return () => {
      cancelled = true
    }
  }, [dataVersion])
  return info
}
