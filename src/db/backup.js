import { getDB, STORES } from './db.js'
import { getSetting, setSetting } from './queries.js'
import { addDays, daysBetween, todayLocale } from '../utils/formatters.js'

const VERSION = 1

// Read every store into a single JSON-serializable envelope.
export async function exportAll() {
  const db = await getDB()
  const data = { version: VERSION, exportedAt: new Date().toISOString() }
  for (const store of STORES) {
    data[store] = await db.getAll(store)
  }
  return data
}

// Validate the full shape BEFORE any DB mutation, so a bad file never wipes data.
export function validateBackup(data) {
  if (!data || typeof data !== 'object') return false
  if (data.version !== VERSION) return false
  return STORES.every((s) => Array.isArray(data[s]))
}

// Clear + reinsert all stores in ONE transaction. Throws (before touching the DB) on
// invalid input; a mid-insert failure rolls the whole transaction back.
export async function importAll(data) {
  if (!validateBackup(data)) throw new Error('Backup non valido')
  const db = await getDB()
  const tx = db.transaction(STORES, 'readwrite')
  for (const store of STORES) {
    const os = tx.objectStore(store)
    await os.clear()
    for (const row of data[store]) await os.put(row)
  }
  await tx.done
}

// Serialize + trigger a file download, then record the export date.
export async function downloadBackup() {
  const json = JSON.stringify(await exportAll(), null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `budget-backup-${todayLocale()}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
  await setSetting('meta.lastExportDate', todayLocale())
}

// Whether to nudge the user to back up, plus the info the banner needs.
export async function checkBackupReminder() {
  const today = todayLocale()
  const lastExportDate = await getSetting('meta.lastExportDate')
  const reminderSnoozedUntil = await getSetting('meta.reminderSnoozedUntil')
  const daysSinceExport = daysBetween(today, lastExportDate)
  const isSnoozed = reminderSnoozedUntil && today < reminderSnoozedUntil
  return {
    show: daysSinceExport > 3 && !isSnoozed,
    daysSinceExport,
    lastExportDate: lastExportDate || null,
  }
}

export async function snoozeReminder(days = 3) {
  await setSetting('meta.reminderSnoozedUntil', addDays(todayLocale(), days))
}
