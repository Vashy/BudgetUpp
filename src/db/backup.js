import { getDB, OPTIONAL_STORES, STORES } from './db.js'
import { getSetting, setSetting } from './queries.js'
import { addDays, daysBetween, localTimestamp, todayLocale } from '../utils/formatters.js'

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
// Optional stores (added after v1 shipped) may be absent, but must be arrays if present.
export function validateBackup(data) {
  if (!data || typeof data !== 'object') return false
  if (data.version !== VERSION) return false
  return STORES.every((s) =>
    OPTIONAL_STORES.includes(s) && data[s] === undefined ? true : Array.isArray(data[s]),
  )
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
    for (const row of data[store] ?? []) await os.put(row)
  }
  await tx.done
}

// Save the backup, letting the user choose where. Returns false if they cancelled
// (so the caller skips the toast / lastExportDate update), true otherwise.
export async function downloadBackup() {
  const json = JSON.stringify(await exportAll(), null, 2)
  const filename = `budget-backup-${localTimestamp()}.json`
  const ok = await writeBackup(json, filename)
  if (ok) await setSetting('meta.lastExportDate', todayLocale())
  return ok
}

// FIXME: this does not work yet — the save-location picker / share path
// fails in practice; needs investigation before relying on it.
async function writeBackup(json, filename) {
  const file = new File([json], filename, { type: 'application/json' })

  // Desktop Chromium: a real save dialog with folder + filename choice.
  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }],
      })
      const writable = await handle.createWritable()
      await writable.write(json)
      await writable.close()
      return true
    } catch (e) {
      if (e?.name === 'AbortError') return false // user cancelled
      // otherwise fall through to the next method
    }
  }

  // Mobile (and any browser with Web Share for files): share sheet → save anywhere.
  // Don't gate on canShare() — Brave reports it false yet still shares fine; just try.
  if (navigator.share) {
    try {
      await navigator.share({ files: [file], title: filename })
      return true
    } catch (e) {
      if (e?.name === 'AbortError') return false // user dismissed the sheet
      // file sharing genuinely unsupported here → fall through to download
    }
  }

  // Fallback: classic download to the default folder.
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
  return true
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
