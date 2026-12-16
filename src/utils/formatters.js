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

// Keep digits and a SINGLE decimal separator — dot or comma, whichever is typed first
// (the other type, and any extras, are dropped). No thousands separators on input, so
// the user never has to remember which one to use.
export function sanitizeAmount(raw) {
  const s = String(raw).replace(/[^\d.,]/g, '')
  const i = s.search(/[.,]/)
  if (i === -1) return s
  const intPart = s.slice(0, i).replace(/[.,]/g, '')
  const decPart = s.slice(i + 1).replace(/[.,]/g, '')
  return intPart + s[i] + decPart
}

// "12,50" | "12.50" | 12.5 -> 1250 (cents). Dot and comma are both treated as the
// decimal separator; only the first one counts.
export function eurosToCents(input) {
  if (typeof input === 'number') return Math.round(input * 100)
  let s = String(input).trim().replace(/,/g, '.')
  const i = s.indexOf('.')
  if (i !== -1) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, '')
  const n = parseFloat(s)
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}

const PERCENT = new Intl.NumberFormat('it-IT', { style: 'percent', maximumFractionDigits: 0 })

// 0.234 -> "23%"; a non-zero share that would round to 0 shows as "<1%".
export function formatPercent(share) {
  return share > 0 && share < 0.01 ? `<${PERCENT.format(0.01)}` : PERCENT.format(share)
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

// Local 'YYYY-MM-DD_HH-MM-SS' — for unique export filenames (no (1)/(2) collisions).
export function localTimestamp(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${todayLocale(date)}_${p(date.getHours())}-${p(date.getMinutes())}-${p(date.getSeconds())}`
}

// Local 'HH:MM' from a Date (defaults to now) — prefills the expense time-of-day input.
// '' on an invalid date so a bad/absent createdAt never renders as 'NaN:NaN'.
export function timeLocale(date = new Date()) {
  if (Number.isNaN(date?.getTime?.())) return ''
  const p = (n) => String(n).padStart(2, '0')
  return `${p(date.getHours())}:${p(date.getMinutes())}`
}

// Orderable instant from a LOCAL day + 'HH:MM'. Seconds/millis come from the real save
// moment so same-minute entries still get a deterministic newest-first order. Returns ISO
// (UTC) — only ever compared, never decoded back to a calendar day.
export function composeTimestamp(ymd, hm, now = new Date()) {
  const d = new Date(`${ymd}T${hm || '00:00'}:00`)
  if (Number.isNaN(d.getTime())) return now.toISOString()
  d.setSeconds(now.getSeconds(), now.getMilliseconds())
  return d.toISOString()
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

// Split expenses into cents that count toward the budget and cents marked `ignored`
// (tracked only, paid with spare money). Rows saved before the flag existed have no
// `ignored` field and count.
export function sumExpenses(expenses) {
  let counted = 0
  let ignored = 0
  for (const e of expenses) {
    if (e.ignored) ignored += e.amount
    else counted += e.amount
  }
  return { counted, ignored }
}

// Monthly contribution (cents) of an amount that recurs every `intervalMonths` months.
// e.g. €1200 annual (12) → €100/month. Exact, smooth, extensible to any N.
export function monthlyAmount(cents, intervalMonths) {
  const n = Number(intervalMonths) || 1
  return Math.round((Number(cents) || 0) / n)
}
