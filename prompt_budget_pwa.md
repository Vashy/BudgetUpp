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

> **Money**: all monetary values (`amount`, `limit`) are **integer cents**
> (€12,34 → `1234`). Convert euros↔cents only at input/display in `utils/formatters.js`. Never sum floats.
>
> **`id`**: every store uses a string `id` from `crypto.randomUUID()` (explicit keyPath, **not**
> `autoIncrement`) so backups round-trip and `categoryId` references stay stable after import.

### store: `incomes`
```
{ id, name: string, amount: number, active: boolean, intervalMonths: number }
```
Recurring incomes (e.g. salary). `intervalMonths` = cadence (1=monthly … 12=yearly). Multiple allowed.
Each income's monthly contribution = `amount / intervalMonths`; the sum **funds** the budget.

### store: `settings`
```
{ key: string, value: any }
```
Global key-value config. **Keys are namespaced** — `pref.*` = user preferences, `meta.*` = internal app
housekeeping (state the user never edits directly). Keys used:
- `pref.currency` → `"EUR"` (default)
- `meta.lastExportDate` → `"YYYY-MM-DD"` (see backup reminder)
- `meta.reminderSnoozedUntil` → `"YYYY-MM-DD"` (see backup reminder)

### store: `monthly_overrides`
```
{ id, year: number, month: number (1-12), limit: number }
```
Optional **manual cap** on a specific month, overriding the auto-derived budget. Index on `[year, month]`.
**Logic**: `monthlyBudget = override(year, month) ?? (monthlyIncome − monthlyFixed)`. `limit` in cents.
Sparse — only months the user explicitly customized.

### store: `categories`
```
{ id, name: string, icon: string (emoji), color: string (hex) }
```
Expense categories. Seed on first run with: 🍽️ Cibo, 🚗 Trasporti, 🏠 Casa, 🛒 Spesa, 🎉 Svago, 💊 Salute, 👕 Abbigliamento, 📦 Altro.
Category names are **user-editable data rows**, not i18n keys — seeded with Italian defaults.

### store: `expenses`
```
{ id, date: string (YYYY-MM-DD), amount: number, categoryId: string, note: string, ignored: boolean }
```
`ignored` = "Fuori budget": recorded and listed, but not subtracted from the budget (a big one-off paid with
spare money). Rows without the field count as normal expenses.

Ad-hoc / **variable** expenses only — the ones you log by hand. Fixed recurring costs live in
`recurring_templates` and are NOT stored here (see [Recurrence model](#recurrence-model)).

### store: `recurring_templates`
```
{ id, amount: number, categoryId: string, note: string, active: boolean, intervalMonths: number }
```
**Fixed recurring costs** (rent, subscriptions, insurance). `intervalMonths` = cadence (1=monthly … 12=yearly).
Each contributes `amount / intervalMonths` to monthly fixed costs, which **reduce** the budget. They are
*not* turned into `expenses` rows. See [Recurrence model](#recurrence-model).

### store: `month_locks` (DB v2)
```
{ id: "YYYY-MM", year, month, lockedOn: "YYYY-MM-DD", lockedAt: ISO,
  incomes: [{ sourceId, name, amount, intervalMonths, monthlyAmount }],
  fixed:   [{ sourceId, note, categoryId, categoryName, categoryIcon, categoryColor, amount, intervalMonths, monthlyAmount }],
  override: number | null, monthlyIncome, monthlyFixed, derivedBudget, monthlyBudget }
```
**Frozen budget snapshot** for a locked month: every active income and fixed cost converted to one month,
plus that month's override, copied at lock time. A locked month reads its budget from here, so later edits
to incomes, fixed costs or overrides only affect unlocked months. Expenses stay live
(`remaining = monthlyBudget − Σ expenses`). Rows are self-contained copies, ready for stats and charts.
Locking is manual, from the 🔒 next to the Dashboard month title: "this month", or "this month and every
earlier one" (back to the first month with an expense or override, previewed as start month + count;
past months get the current entries, and months already locked are skipped). Unlocking asks for confirmation and deletes the snapshot. Optional
in backups, so a file exported before v2 still imports.

---

## Core logic — Budget (cashflow)

```js
monthlyIncome  = Σ active incomes   amount / intervalMonths
monthlyFixed   = Σ active recurring amount / intervalMonths
monthlyBudget  = override(year, month) ?? (monthlyIncome − monthlyFixed)
spentThisMonth = Σ expenses where date in current month && !ignored   // variable expenses only
remaining      = monthlyBudget − spentThisMonth
```

`remaining` is **the app's primary number** — always visible, updated in real time.

The budget is **auto-derived**: income funds it, fixed costs reduce it. A per-month override is an optional
manual cap on top. There is no manual annual limit.

**Empty-state**: when nothing is configured (no active income, no active fixed cost, no override) the
Dashboard shows an "imposta entrate e spese fisse" prompt instead of numbers. All values are integer cents,
never `NaN`.

---

## Recurrence model

Income and fixed expenses share a **cadence in months** (`intervalMonths`) — how often the amount recurs.
Their monthly contribution is amortized: `monthlyAmount = round(amount / intervalMonths)` (`monthlyAmount()`
in `utils/formatters.js`). Smooth and exact — a €1200 annual bill counts as €100 every month.

### Supported cadences

| `intervalMonths` | Label (i18n `recurrence.<n>`) |
|------------------|-------------------------------|
| `1`  | Mensile |
| `2`  | Ogni 2 mesi |
| `3`  | Trimestrale |
| `6`  | Semestrale |
| `12` | Annuale |
| `24` | Ogni 2 anni |

The list lives in `src/constants.js` (`CADENCES`); extend by adding a number + an i18n label. Used by both
the income and the fixed-expense selectors.

### Fixed expenses are not materialized

Recurring/fixed expenses are **never** written into the `expenses` store — they only feed `monthlyFixed`.
This avoids double-counting (they're already subtracted from the budget) and keeps the expense list to
actual variable spending. No cursor, no due date, no "Conferma ricorrenti", no `recurringId`.

> Cadence is in **months** (not weeks) because the budget is monthly — division is exact, with no
> 4-week/28-day drift.

---

## Screens (bottom tab navigation)

> All user-facing strings below are entries in `i18n/locales/it.json`, referenced via `t('namespace.key')`.
> Italian copy is shown for clarity.

### 1. Dashboard `/`

1. **Header**: current month with `< >` arrows to navigate months
2. **Primary card** — at least 35% of the screen:
   - Big number: `remaining` (€ left this month)
   - Dynamic color on `remaining / monthlyBudget`: green `≥ 50%`, orange `≥ 20% && < 50%`, red `< 20%` (incl. `remaining < 0`, over-budget)
   - Subtitle: "spesi X€ su Y€", plus "+ Z€ fuori budget" when the month has ignored expenses
   - Linear progress bar
3. **Secondary card** (3 stats): monthly income | monthly fixed costs | budget (`*` marks a month that's been manually overridden)
4. **Latest expenses list** (max 10, link to full list):
   - Each row: category icon, note, date, amount
   - Tap opens detail/edit modal
5. **FAB** (+) bottom-right to add an expense. New expense: `date` defaults to **today** (local date), regardless of the month being viewed via arrows; editable in the form.

### 2. Expenses `/expenses`

- Month/year filter at top (default current month)
- Live text search by note **across every month**: replaces the month view while the box has text. Results newest first under month headings, 50 at a time with a "Carica altre" button; count and total of all matches on top. Clearing the box returns to the selected month
- Reverse-chronological list (newest first)
- Each row:
  - Category icon (colored), note, date, amount
  - Swipe left → delete (with confirm)
  - Swipe right → clone (opens prefilled form, date = today)
  - Tap → detail modal with Edit / Clone / Delete
- Month total at the bottom (ignored expenses excluded, their sum on a separate line when > 0)
- Ignored expenses carry a "Fuori budget" label and a dimmed amount

### 3. Stats `/stats`

- Month / year switch with `< >` arrows (default current month; year = calendar year)
- Donut of spending by category, largest slice first; total in the center. Tapping a slice or its row highlights it and shows its amount and share in the center
- Variable and recurring subtotals, then a list of categories with amount, share and recurring part
- Recurring costs count at their amortized monthly amount, from the snapshot in locked months. In year view they count from the first month with data through the current month
- "Fuori budget" expenses are excluded; a toggle includes them (shown only when the period has some)

### 4. Settings `/settings`

- **Incomes**: list + add. Each: name, amount, **cadence** (`intervalMonths`), active toggle, edit, delete. The row shows its ≈ monthly equivalent. Active incomes fund the budget.
- **Budget**: read-only **derived budget** ("Budget mensile (calcolato)" = monthly income − monthly fixed). Below, a "Personalizza mesi" accordion: 12-month grid where each month can be overridden with a manual cap; blank = use the derived value.
- **Categories**: list with color+emoji, full CRUD. **Delete** reassigns referencing expenses and recurring costs to **📦 Altro**; "Altro" is the non-deletable fallback sink (recreate if missing).
- **Recurring expenses** (fixed costs): template list, active toggle, full CRUD. Each has amount, category, note, and a **cadence selector** (`intervalMonths`, see Recurrence model); the row shows its ≈ monthly equivalent. These feed the budget — they are **not** added to the expense list.
- **Backup & restore** (dedicated section below).

---

## QoL features

- **Clone expense**: copies amount, category, note into a new expense with date = today. Available from the list (swipe), the detail modal, and the form via "Salva e clona" (saves current then reopens prefilled). The `ignored` flag is not copied.
- **Expense outside the budget**: the "Fuori budget" toggle in the form sets `ignored`; editable at any time, also in locked months.
- **Fixed costs**: income and recurring expenses carry a monthly cadence and feed the budget directly (income adds, fixed subtracts), amortized per month (see [Recurrence model](#recurrence-model)). They never appear in the expense list.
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
  "recurring_templates": [...],
  "month_locks": [...]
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

- **String catalog**: namespaced JSON keys (e.g. `dashboard.spentOf`, `backup.reminder.ago`). Adding a language = drop `en.json` beside `it.json` and register it.
- **Access**: `const t = useT()` then `t('backup.reminder.snooze')`. Interpolation via `{param}` placeholders: `t('dashboard.spentOf', { spent, limit })`. Pass already-formatted money/dates as params.
- **Provider**: wrap `<App>` in `<I18nProvider>`. Default locale `it`; optionally pick `navigator.language` when a matching locale exists, fallback `it`.
- **Not i18n**: category names and other user-editable DB rows are **data**, not catalog keys.
- **Formatting**: numbers/dates/currency stay in `utils/formatters.js` (`Intl`-based, locale-aware), separate from the string catalog.

### `it.json` (shape example)
```json
{
  "nav": { "dashboard": "Home", "expenses": "Spese", "stats": "Statistiche", "settings": "Impostazioni" },
  "recurrence": { "1": "Mensile", "2": "Ogni 2 mesi", "3": "Trimestrale", "6": "Semestrale", "12": "Annuale", "24": "Ogni 2 anni" },
  "dashboard": {
    "spentOf": "spesi {spent} su {limit}",
    "income": "Entrate",
    "fixed": "Spese fisse",
    "budget": "Budget",
    "emptyBudget": "Imposta entrate e spese fisse"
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
- **Service Worker** (via vite-plugin-pwa, `generateSW`): **Workbox precache** of all built assets (with revision hashes) + `registerType: 'prompt'`: a new build waits until the user taps "Aggiorna" in an in-app banner (checked at launch and on resume), so an update never reloads over a half-typed form. **Not** a runtime `CacheFirst` rule on the shell — revisioned precache avoids getting stuck on a stale `index.html` after a deploy. 100% offline after first load.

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
    ExpenseRow.jsx         # swipeable row, shared by month view and search
    ExpenseDetail.jsx      # detail modal
    Stats.jsx              # spending by category, month / year
    CategoryDonut.jsx      # SVG donut used by Stats
    Settings.jsx
    BackupRestore.jsx      # JSON export/import
    RecurringBanner.jsx
    BottomNav.jsx
  db/
    db.js                  # idb setup, store creation, first-run seeding
    queries.js             # all CRUD operations
    backup.js              # exportAll(), importAll(), checkBackupReminder()
  hooks/
    useBudget.js           # computes remaining, monthlyBudget, etc.
    useExpenses.js
    useCategorySpending.js
    useExpenseSearch.js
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
vite.config.js             # VitePWA configured (generateSW, prompt updates)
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
