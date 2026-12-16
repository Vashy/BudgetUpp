import { openDB } from 'idb'

export const DB_NAME = 'budget-app'
const DB_VERSION = 2

// Sentinel id for the non-deletable fallback category. Deleting any other category
// reassigns its expenses and recurring costs here (see queries.deleteCategory).
export const ALTRO_ID = 'altro'

export const STORES = [
  'incomes',
  'settings',
  'monthly_overrides',
  'categories',
  'expenses',
  'recurring_templates',
  'month_locks',
]

// Stores added after backup format v1 shipped: older backups may lack them, so import
// treats them as optional (missing → empty) instead of rejecting the file.
export const OPTIONAL_STORES = ['month_locks']

// Seeded on first run only (store creation). Fixed slug ids so they're stable across
// reinstalls and recognizable in code; user-added categories get a uuid.
const SEED_CATEGORIES = [
  { id: 'cibo', name: 'Cibo', icon: '🍽️', color: '#f59e0b' },
  { id: 'trasporti', name: 'Trasporti', icon: '🚗', color: '#3b82f6' },
  { id: 'casa', name: 'Casa', icon: '🏠', color: '#10b981' },
  { id: 'spesa', name: 'Spesa', icon: '🛒', color: '#8b5cf6' },
  { id: 'svago', name: 'Svago', icon: '🎉', color: '#ec4899' },
  { id: 'salute', name: 'Salute', icon: '💊', color: '#ef4444' },
  { id: 'abbigliamento', name: 'Abbigliamento', icon: '👕', color: '#14b8a6' },
  { id: ALTRO_ID, name: 'Altro', icon: '📦', color: '#64748b' },
]

let dbPromise

export function getDB() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion, _newVersion, tx) {
        if (!db.objectStoreNames.contains('incomes')) {
          db.createObjectStore('incomes', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' })
        }
        if (!db.objectStoreNames.contains('monthly_overrides')) {
          const s = db.createObjectStore('monthly_overrides', { keyPath: 'id' })
          s.createIndex('year_month', ['year', 'month'], { unique: false })
        }
        if (!db.objectStoreNames.contains('categories')) {
          const s = db.createObjectStore('categories', { keyPath: 'id' })
          SEED_CATEGORIES.forEach((c, i) => s.put({ ...c, order: i }))
        }
        if (!db.objectStoreNames.contains('expenses')) {
          const s = db.createObjectStore('expenses', { keyPath: 'id' })
          s.createIndex('by_date', 'date')
        }
        if (!db.objectStoreNames.contains('recurring_templates')) {
          db.createObjectStore('recurring_templates', { keyPath: 'id' })
        }
        // v2: per-month budget snapshots, keyed by 'YYYY-MM' (one lock per month).
        if (!db.objectStoreNames.contains('month_locks')) {
          db.createObjectStore('month_locks', { keyPath: 'id' })
        }
        // Default settings (key-value), fresh install only — an upgrade must not reset
        // the user's choice. Namespaced: pref.* user prefs, meta.* housekeeping.
        if (oldVersion < 1) {
          tx.objectStore('settings').put({ key: 'pref.currency', value: 'EUR' })
        }
      },
    })
  }
  return dbPromise
}

// Wipe all stores and re-seed defaults (categories + currency), in one transaction.
// Use this to start fresh — works while the app is open, with no DB-delete / connection
// gymnastics (deleteDatabase is blocked by the app's live connection).
export async function resetData() {
  const db = await getDB()
  const tx = db.transaction(STORES, 'readwrite')
  for (const store of STORES) await tx.objectStore(store).clear()
  const categories = tx.objectStore('categories')
  SEED_CATEGORIES.forEach((c, i) => categories.put({ ...c, order: i }))
  tx.objectStore('settings').put({ key: 'pref.currency', value: 'EUR' })
  await tx.done
}
