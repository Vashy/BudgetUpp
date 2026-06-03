// All money is stored as integer cents. Convert only at the edges (input parse / display).

const EUR = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

// cents (int) -> "€ 1.234,56"  (symbol-first per spec)
export function formatEuro(cents) {
  const value = (Number(cents) || 0) / 100
  return `€ ${EUR.format(value)}`
}

// Strip everything except digits, dots (thousands) and a single comma (decimal).
// Used to keep money inputs numeric as the user types / pastes.
export function sanitizeAmount(raw) {
  let s = String(raw).replace(/[^\d.,]/g, '')
  const firstComma = s.indexOf(',')
  if (firstComma !== -1) {
    s = s.slice(0, firstComma + 1) + s.slice(firstComma + 1).replace(/,/g, '')
  }
  return s
}

// "1.234,56" | "1234,56" | "1234.56" | 1234.56 -> 123456 (cents).
// Tolerates Italian decimal comma and thousands dots.
export function eurosToCents(input) {
  if (typeof input === 'number') return Math.round(input * 100)
  const normalized = String(input).trim().replace(/\./g, '').replace(',', '.')
  const n = parseFloat(normalized)
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}

const DATE_SHORT = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' })
const DATE_FULL = new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' })

// ISO string or 'YYYY-MM-DD' -> "3 giu" (short) or "03/06/2026" (full)
export function formatDate(iso, style = 'short') {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return (style === 'full' ? DATE_FULL : DATE_SHORT).format(d)
}

// LOCAL calendar date as 'YYYY-MM-DD'. Never toISOString() — that is UTC and shifts
// the day near midnight in UTC+1/+2.
export function todayLocale(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

// Whole days between two 'YYYY-MM-DD' strings (a - b). Infinity if b is missing/invalid.
export function daysBetween(a, b) {
  if (!b) return Infinity
  const da = Date.parse(`${a}T00:00:00`)
  const db = Date.parse(`${b}T00:00:00`)
  if (Number.isNaN(da) || Number.isNaN(db)) return Infinity
  return Math.round((da - db) / 86400000)
}

// Add N days to a 'YYYY-MM-DD', return 'YYYY-MM-DD' (local).
export function addDays(ymd, days) {
  const d = new Date(`${ymd}T00:00:00`)
  d.setDate(d.getDate() + days)
  return todayLocale(d)
}

// Monthly contribution (cents) of an amount that recurs every `intervalMonths` months.
// e.g. €1200 annual (12) → €100/month. Exact, smooth, extensible to any N.
export function monthlyAmount(cents, intervalMonths) {
  const n = Number(intervalMonths) || 1
  return Math.round((Number(cents) || 0) / n)
}
