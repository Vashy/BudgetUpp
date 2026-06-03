# Prompt — Personal Budget PWA (Claude Code)

Build an **offline-first Progressive Web App** for personal budget management, installable
on Android via Chrome — no Android Studio, no Play Store.

> **Code is English-only** (identifiers, functions, comments). **User-facing copy is Italian**,
> but every string lives in an external locale file (see [Internationalization](#internationalization-i18n))
> so adding a language is drop-in.

---

## Tech stack

- **React 18 + Vite**
- **vite-plugin-pwa** — service worker + manifest for Android install
- **Tailwind CSS** — styling
- **idb** — IndexedDB wrapper for local persistence
- **No backend, no account, no cloud sync** — everything on-device

---

## Data model (IndexedDB — db name: `budget-app`)

> **Money**: all monetary values (`amount`, `limit`, `annualLimit`) are **integer cents**
> (€12,34 → `1234`). Convert euros↔cents only at input/display in `utils/formatters.js`. Never sum floats.
>
> **`id`**: every store uses a string `id` from `crypto.randomUUID()` (explicit keyPath, **not**
> `autoIncrement`) so backups round-trip and references (`categoryId`, `recurringId`) stay stable after import.

### store: `incomes`
```
{ id, name: string, amount: number, active: boolean }
```
Fixed monthly incomes (e.g. salary). Multiple allowed.

### store: `settings`
```
{ key: string, value: any }
```
Global key-value config. **Keys are namespaced** — `pref.*` = user preferences, `meta.*` = internal app
housekeeping (state the user never edits directly). Keys used:
- `pref.annualLimit` → number (annual spending limit, in cents)
- `pref.currency` → `"EUR"` (default)
- `meta.lastExportDate` → `"YYYY-MM-DD"` (see backup reminder)
- `meta.reminderSnoozedUntil` → `"YYYY-MM-DD"` (see backup reminder)

### store: `monthly_overrides`
```
{ id, year: number, month: number (1-12), limit: number }
```
Budget override for a specific month. Index on `[year, month]`.
**Logic**: effective monthly limit = `override(year, month) ?? annualLimit / 12`, where `override`
filters the store by `year` + `month`. `limit` in cents.

### store: `categories`
```
{ id, name: string, icon: string (emoji), color: string (hex) }
```
Expense categories. Seed on first run with: 🍽️ Cibo, 🚗 Trasporti, 🏠 Casa, 🛒 Spesa, 🎉 Svago, 💊 Salute, 👕 Abbigliamento, 📦 Altro.
Category names are **user-editable data rows**, not i18n keys — seeded with Italian defaults.

### store: `expenses`
```
{ id, date: string (ISO), amount: number, categoryId: string,
  note: string, recurringId: string|null }
```
`recurringId` non-null marks the expense as part of a recurring series.

### store: `recurring_templates`
```
{ id, amount: number, categoryId: string, note: string, active: boolean,
  intervalWeeks: number, anchorDate: string (YYYY-MM-DD), nextDueDate: string (YYYY-MM-DD) }
```
Templates for recurring expenses. **Recurrence is interval-based, measured in weeks** (`intervalWeeks`) —
no hardcoded "monthly". `nextDueDate` is the scheduling cursor (next occurrence); `anchorDate` is the
first occurrence (set on creation). See [Recurrence model](#recurrence-model).

---

## Core logic — Remaining budget

```js
totalIncome     = sum(incomes where active === true)
monthlyLimit    = override(year, month) ?? annualLimit / 12
spentThisMonth  = sum(expenses where date in current month)
remaining       = monthlyLimit - spentThisMonth
```

`remaining` is **the app's primary number** — always visible, updated in real time.

**Defaults & empty-state**: `annualLimit` defaults to `0` (never `undefined`/`NaN`). If `annualLimit === 0`
and no override for the month, `monthlyLimit = 0` and the Dashboard shows an "imposta budget" empty-state
instead of numbers. `totalIncome` is **informational only** — it does NOT feed `remaining`.

---

## Recurrence model

Recurring expenses are **interval-based**, not hardcoded to calendar months. Each template stores
`intervalWeeks` (number of weeks between occurrences) — adding a new cadence is just a new number in the
options list, no schema or logic change.

### Supported intervals (v1)

| `intervalWeeks` | Label (i18n key `recurrence.<weeks>`) |
|-----------------|----------------------------------------|
| `4`             | Mensile                                |
| `8`             | Ogni 2 mesi                            |
| `52`            | Annuale                                |
| `104`           | Ogni 2 anni                            |

Extending = add a row (e.g. `2` → "Ogni 2 settimane", `26` → "Semestrale"). The Settings selector is driven
by this list; the scheduling logic below is interval-agnostic.

> **Note**: cadence is in **weeks**, so "monthly" = every 4 weeks (28 days → ~13×/year), **not** calendar-month
> aligned. Fine for week-cadence bills; if you need true calendar-month recurrence (same day each month), that
> needs a separate month-step branch — flag it.

### Scheduling — due detection & materialization

`nextDueDate` is the cursor. A template is **due** when `active && todayLocale() >= nextDueDate`.
Materializing catches up any missed periods:

```js
// for each active, due template
while (active && todayLocale() >= template.nextDueDate) {
  await addExpense({
    date: template.nextDueDate,
    amount: template.amount,
    categoryId: template.categoryId,
    note: template.note,
    recurringId: template.id,
  });
  template.nextDueDate = addDays(template.nextDueDate, template.intervalWeeks * 7);
}
await save(template); // cursor now past today → idempotent, no duplicates on re-run
```

- **On create**: `anchorDate` = user-chosen first date (default today); `nextDueDate = anchorDate`.
- **Idempotency**: the advancing `nextDueDate` cursor *is* the dedup mechanism — re-running materialize is a no-op once `nextDueDate > today`. (Replaces any "exists this month" check, which doesn't generalize to non-monthly intervals.)
- **Catch-up**: a yearly/2-yearly template opened months late still creates exactly the occurrences whose due date has passed, each dated correctly.

---

## Screens (bottom tab navigation)

> All user-facing strings below are entries in `i18n/locales/it.json`, referenced via `t('namespace.key')`.
> Italian copy is shown for clarity.

### 1. Dashboard `/`

1. **Header**: current month with `< >` arrows to navigate months
2. **Primary card** — at least 35% of the screen:
   - Big number: `remaining` (€ left this month)
   - Dynamic color on `remaining / monthlyLimit`: green `≥ 50%`, orange `≥ 20% && < 50%`, red `< 20%` (incl. `remaining < 0`, over-budget)
   - Subtitle: "spesi X€ su Y€"
   - Linear progress bar
3. **Secondary card**: total income for the month | monthly limit | optional "+X€ non spesi a [previous month]" (informational only)
4. **Latest expenses list** (max 10, link to full list):
   - Each row: category icon, note, date, amount
   - Tap opens detail/edit modal
5. **Recurring banner** (shown whenever **due** templates exist — see [Recurrence model](#recurrence-model)):
   - "Hai X spese ricorrenti da confermare" → "Gestisci" button (X = count of due templates)
   - Confirming materializes them (cursor-based, catches up missed periods); the advancing `nextDueDate` prevents duplicates on reopen/re-confirm.
6. **FAB** (+) bottom-right to add an expense. New expense: `date` defaults to **today** (local date), regardless of the month being viewed via arrows; editable in the form.

### 2. Expenses `/expenses`

- Month/year filter at top (default current month)
- Live text search by note
- Reverse-chronological list (newest first)
- Each row:
  - Category icon (colored), note, date, amount
  - Swipe left → delete (with confirm)
  - Swipe right → clone (opens prefilled form, date = today)
  - Tap → detail modal with Edit / Clone / Delete
- Month total at the bottom

### 3. Settings `/settings`

- **Incomes**: list + add. Each: name, amount, active toggle, edit, delete.
- **Budget**: `Annual budget` field → auto-shows "= X€/month". Below, a "Customize months" accordion: 12-month grid with overridable amount; untouched months show the default value.
- **Categories**: list with color+emoji, full CRUD. **Delete** reassigns referencing expenses to **📦 Altro**; "Altro" is the non-deletable fallback sink (recreate if missing).
- **Recurring expenses**: template list, active toggle, full CRUD. Each template has a **recurrence selector** (dropdown of supported `intervalWeeks`, see Recurrence model) and shows its `nextDueDate`. + **"Conferma ricorrenti"** button (materializes all due templates).
- **Backup & restore** (dedicated section below).

---

## QoL features

- **Clone expense**: copies amount, category, note into a new expense with date = today. Available from the list (swipe), the detail modal, and the form via "Salva e clona" (saves current then reopens prefilled).
- **Recurring**: interval-based (see [Recurrence model](#recurrence-model)). The dashboard banner proposes confirming any **due** templates; confirming adds them as normal expenses with `recurringId` set and `date = nextDueDate` (catching up missed periods). A manual **"Conferma ricorrenti"** trigger also lives in Settings → Recurring expenses.
- **Month navigation**: the `< >` arrows in the dashboard (and expenses list) inspect past/future months without changing the working "current" month.

---

## Backup & restore

### Export
"Esporta backup" button in Settings. Downloads `budget-backup-YYYY-MM-DD.json` with every store:

```json
{
  "version": 1,
  "exportedAt": "2025-06-03T10:00:00.000Z",
  "incomes": [...],
  "settings": [...],
  "monthly_overrides": [...],
  "categories": [...],
  "expenses": [...],
  "recurring_templates": [...]
}
```

Implementation: read all stores via `idb`, serialize to JSON, download via
`URL.createObjectURL(new Blob([json], { type: 'application/json' }))`.

### Import
"Ripristina da backup" button in Settings. Opens a file picker (`<input type="file" accept=".json">`).
After selection:
1. **Validate before touching the DB**: parse JSON, check `version === 1` and that every expected store is an array. If invalid → error, **no data changes**.
2. Confirmation dialog: **"Questa operazione sovrascriverà tutti i dati attuali. Continuare?"**
3. If confirmed: clear + reinsert **all** stores in a **single idb transaction** (`readwrite` over all stores together) → a failed insert rolls back, data intact.
4. Confirmation toast + UI reload.

### Backup reminder

No silent auto-backup. The app periodically reminds the user to run a manual export.

#### Logic

Two `settings` keys:
- `meta.lastExportDate` — `"YYYY-MM-DD"`, updated on every completed manual export
- `meta.reminderSnoozedUntil` — `"YYYY-MM-DD"`, set when the user dismisses the banner

On each app open:

```js
const today = todayLocale();          // 'YYYY-MM-DD' in local time — NOT toISOString (UTC)
const lastExportDate = await getSetting('meta.lastExportDate');
const reminderSnoozedUntil = await getSetting('meta.reminderSnoozedUntil');
const daysSinceExport = daysBetween(today, lastExportDate); // Infinity if never exported
const isSnoozed = reminderSnoozedUntil && today < reminderSnoozedUntil;

const showReminder = daysSinceExport > 3 && !isSnoozed;
```

> `todayLocale()` and `daysBetween()` live in `utils/formatters.js`. **Never** use
> `new Date().toISOString().slice(0,10)` for calendar dates: in UTC+1/+2 near midnight it returns the
> wrong day. Same rule for "first 5 days of the month" and `date = today`.

#### UI — Reminder banner

Non-intrusive banner at the top of the Dashboard (below header, above primary card):

```
┌──────────────────────────────────────────────────┐
│ 💾 Ultimo backup: 5 giorni fa                    │
│    [Esporta ora]          [Ricordami tra 3 giorni] │
└──────────────────────────────────────────────────┘
```

- Never exported: "Nessun backup eseguito"
- **"Esporta ora"**: runs export → updates `meta.lastExportDate` → hides banner
- **"Ricordami tra 3 giorni"**: sets `meta.reminderSnoozedUntil = today + 3 days` → hides banner until then
- Not a modal; never blocks the app.

### UX note
In the Backup section, show a small note (i18n key):
> "I tuoi dati sono salvati solo su questo dispositivo. Esegui un backup periodico per non perderli in caso di reset o reinstallazione del browser."

---

## Internationalization (i18n)

UI copy is Italian today, but architected for drop-in locales — the **classic external-files pattern**.
Lightweight custom implementation (React context, zero extra deps); locale JSON is bundled → fully offline.

### Structure
```
src/i18n/
  index.jsx              # I18nProvider, useT() → t(key, params), setLocale
  locales/
    it.json              # Italian (default + currently the only shipped locale)
```

- **String catalog**: namespaced JSON keys (e.g. `dashboard.recurringBanner`, `backup.reminder.ago`). Adding a language = drop `en.json` beside `it.json` and register it.
- **Access**: `const t = useT()` then `t('backup.reminder.snooze')`. Interpolation via `{param}` placeholders: `t('dashboard.spentOf', { spent, limit })`. Pass already-formatted money/dates as params.
- **Provider**: wrap `<App>` in `<I18nProvider>`. Default locale `it`; optionally pick `navigator.language` when a matching locale exists, fallback `it`.
- **Not i18n**: category names and other user-editable DB rows are **data**, not catalog keys.
- **Formatting**: numbers/dates/currency stay in `utils/formatters.js` (`Intl`-based, locale-aware), separate from the string catalog.

### `it.json` (shape example)
```json
{
  "nav": { "dashboard": "Home", "expenses": "Spese", "settings": "Impostazioni" },
  "recurrence": { "4": "Mensile", "8": "Ogni 2 mesi", "52": "Annuale", "104": "Ogni 2 anni" },
  "dashboard": {
    "spentOf": "spesi {spent} su {limit}",
    "unspentPrev": "+{amount} non spesi a {month}",
    "recurringBanner": "Hai {count} spese ricorrenti da confermare",
    "manage": "Gestisci",
    "emptyBudget": "Imposta il tuo budget"
  },
  "backup": {
    "overwriteConfirm": "Questa operazione sovrascriverà tutti i dati attuali. Continuare?",
    "reminder": {
      "ago": "Ultimo backup: {days} giorni fa",
      "never": "Nessun backup eseguito",
      "exportNow": "Esporta ora",
      "snooze": "Ricordami tra 3 giorni"
    }
  }
}
```

> Optional later: basic pluralization (`{count} spesa` / `{count} spese`) via a tiny plural helper in `index.jsx`. Not required for v1.

---

## PWA — requirements

- `manifest.json`: `name: "Budget"`, `short_name: "Budget"`, `display: standalone`, `orientation: portrait`, `theme_color: #0f172a`, `background_color: #0f172a`
- Icons: SVG placeholders for 192×192 and 512×512 (dark bg, white € symbol)
- **Service Worker** (via vite-plugin-pwa, `generateSW`): **Workbox precache** of all built assets (with revision hashes) + `registerType: 'autoUpdate'`. **Not** a runtime `CacheFirst` rule on the shell — revisioned precache avoids getting stuck on a stale `index.html` after a deploy. 100% offline after first load.

### Persistent storage

At startup (in `main.jsx` or `App.jsx`), request persistent storage immediately:

```js
async function requestPersistentStorage() {
  if (navigator.storage?.persist) {
    const granted = await navigator.storage.persist();
    console.log(granted ? '[Storage] Persistent ✓' : '[Storage] Best-effort');
  }
}
requestPersistentStorage();
```

When the PWA is installed to the Android home screen, Chrome grants persistence automatically,
preventing IndexedDB eviction under low-storage conditions.

---

## UI/UX

- **Theme**: fixed dark mode (not system preference) — bg `#0f172a` (slate-900)
- **Language**: Italian throughout the UI (via i18n catalog)
- **Currency**: EUR, format `€ 1.234,56` (`formatEuro(cents)` in `utils/formatters.js`)
- **Viewport**: optimized for 375–430px (mobile-first), usable on tablet too
- **Transitions**: light fade/slide between screens (not heavy)
- **Toasts**: feedback for save, delete, clone

---

## File structure

```
src/
  components/
    Dashboard.jsx
    ExpenseForm.jsx        # add/edit expense
    ExpenseList.jsx
    ExpenseDetail.jsx      # detail modal
    Settings.jsx
    BackupRestore.jsx      # JSON export/import
    RecurringBanner.jsx
    BottomNav.jsx
  db/
    db.js                  # idb setup, store creation, first-run seeding
    queries.js             # all CRUD operations
    backup.js              # exportAll(), importAll(), checkBackupReminder()
  hooks/
    useBudget.js           # computes remaining, monthlyLimit, etc.
    useExpenses.js
    useSettings.js
  i18n/
    index.jsx              # I18nProvider, useT(), setLocale
    locales/
      it.json              # Italian strings (default)
  utils/
    formatters.js          # formatEuro (cents→€), eurosToCents, formatDate, todayLocale, daysBetween, addDays
  App.jsx                  # wrapped in <I18nProvider>
  main.jsx
public/
  icons/
    icon-192.svg
    icon-512.svg
  manifest.json
vite.config.js             # VitePWA configured (generateSW, autoUpdate)
```

---

## Implementation order

1. Scaffold Vite + React + Tailwind + vite-plugin-pwa + idb
2. **i18n** skeleton — `I18nProvider`, `useT()`, `it.json` (so components use `t()` from the start)
3. `db.js` and `queries.js` — all stores, seeding, queries
4. `useBudget.js` — core remaining calculation
5. **Dashboard** — full primary screen
6. **ExpenseForm** — add expense with "Salva e clona"
7. **ExpenseList** — list with swipe, clone, delete
8. **Settings** — all sections including Backup
9. `backup.js` — `exportAll()`, `importAll()`, `checkBackupReminder()` + `BackupRestore.jsx` + dashboard reminder banner
10. Recurring banner + month navigation
11. PWA manifest + service worker + persistent storage + install test
