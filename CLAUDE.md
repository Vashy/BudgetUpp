# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Current state

Implemented — all 7 build milestones. Stack installed; production build and the data-layer smoke check are green. `prompt_budget_pwa.md` is the spec / source of truth. **Code & identifiers are English; UI copy is Italian via the i18n catalog** (`src/i18n/locales/it.json`). Four screens (Dashboard / Expenses / Stats / Settings) via **state-based tab nav — no react-router**.

## Stack & commands

React 18 + Vite, vite-plugin-pwa (`generateSW` + `prompt` updates), Tailwind CSS, `idb`. No backend / accounts / cloud — all data on-device.

- `npm install` — deps (already installed)
- `npm run dev` — dev server
- `npm run build` — production build (emits `dist/sw.js` + `dist/manifest.webmanifest`)
- `npm run preview` — serve the build (use this for PWA install / offline testing, not `dev`)
- `node scripts/smoke-db.mjs` — headless data-layer check (queries + backup round-trip + month locks + category spending and detail + search + v1→v2 upgrade) via `fake-indexeddb`
- `node scripts/gen-test-backup.mjs [out.json]` — writes an importable sample backup (default `test-backup.json`, gitignored): 4 months of data relative to today, oldest 2 locked before a rent increase

The smoke script substitutes for click-testing the data layer (no browser available in CI). No UI test runner yet — confirm before adding one.

## Architecture

Bottom-tab PWA, four screens via state-based tab nav (no router). Shared app glue — a data-version `reload()` trigger that hooks depend on to refetch after mutations, a toast, the global expense add/edit modal, and the in-app confirm dialog (`askConfirm`) — lives in `src/state/app.jsx` (`useApp`). Layout: `components/` (+ `components/settings/`), `db/`, `hooks/`, `i18n/`, `state/`, `utils/`. Data hooks (`useBudget`, `useCategories`, `useMonthExpenses`, …) re-query whenever `dataVersion` bumps.

**Data layer (`src/db/`)** — IndexedDB `budget-app`, all CRUD funnels through `queries.js`; store setup in `db.js`; backup logic isolated in `backup.js`. Stores: `incomes`, `settings` (key-value), `monthly_overrides`, `categories` (emoji-prepopulated), `expenses`, `recurring_templates`, `month_locks` (DB v2, keyed `YYYY-MM`). Schema bumps go in `db.js` `upgrade()`: guard fresh-install-only writes with `oldVersion < 1`, and list stores added after backup v1 in `OPTIONAL_STORES` so older backups still import. Settings keys are namespaced: `pref.*` = user preferences (`pref.currency`), `meta.*` = app housekeeping (`meta.lastExportDate`, `meta.reminderSnoozedUntil`).

**Core budget math** — cashflow model; central value `remaining`, recomputed live in `hooks/useBudget.js` (all cents):
```
monthlyIncome = Σ active incomes   amount / intervalMonths
monthlyFixed  = Σ active recurring amount / intervalMonths
monthlyBudget = override(year, month) ?? (monthlyIncome − monthlyFixed)
remaining     = monthlyBudget − Σ (variable, not ignored) expenses this month
```
Budget is **auto-derived** from income minus fixed costs; a per-month override is an optional manual **cap** on top. No `annualLimit`. A **locked** month skips this and reads income/fixed/budget from its `month_locks` snapshot; `remaining` still subtracts live expenses.

### Invariants that span files
- **Money is integer cents everywhere.** `amount`, `limit` (override) stored as integers (€12,34 → `1234`). Convert euro↔cents only at input/display in `utils/formatters.js`. Never sum floats.
- **IDs are `crypto.randomUUID()` strings** (explicit keyPath, not `autoIncrement`) so backup round-trips and `categoryId` refs stay stable across import. (Seeded categories use fixed slug ids; `altro` is the sentinel.)
- **Budget is auto-derived, not stored** — except for locked months. `monthlyBudget = (Σ active income − Σ active fixed)` amortized, optionally overridden per month (`monthly_overrides` = the manual cap). Income **funds** the budget; fixed costs **reduce** it. Empty-state when nothing is configured (no income/fixed/override).
- **Month lock = frozen snapshot** (`lockMonths` / `unlockMonth` in `queries.js`). Manual only (🔒 next to the Dashboard month title): "this month" or "this month and every earlier one" (back to the first month with an expense or override; the sheet previews the start month and count before locking). Bulk locking past months copies the **current** entries, since there is no history. The snapshot row is self-contained: every active income and fixed cost with name/note, category name/icon/color, original amount, `intervalMonths`, `monthlyAmount`, plus the month's override and stored totals. Editing or deleting sources, or changing a locked month's override, never changes it. Already-locked months are skipped, never overwritten. Expenses in a locked month stay editable. Unlocking asks for confirmation, deletes the snapshot, and the month goes back to live math. The Settings cap grid shows locked months read-only.
- **Cadence is in months** — `intervalMonths` on both `incomes` and `recurring_templates`; supported `1/2/3/6/12/24` in `src/constants.js` (`CADENCES`), extensible. Monthly contribution = `amount / intervalMonths` (`monthlyAmount()`) — amortized/smoothed (annual bill → 1/12 each month). **Recurring expenses are fixed costs that feed the budget; they are NOT materialized into the expense list** (no `recurringId`, no cursor, no due banner). The `expenses` store holds only ad-hoc/variable spending.
- **Ignored expenses** (`ignored: true`, UI "Fuori budget") are tracked but never subtracted from `remaining`. Expense totals go through `sumExpenses()` in `utils/formatters.js` (`{ counted, ignored }`), or `getCategorySpending()` when split by category; never sum `amount` directly elsewhere. Rows predating the flag lack the field and count, so test truthiness, not `=== false`. They still mark a month as having data for bulk locking.
- **Spending by category** (`getCategorySpending` in `queries.js`, Stats screen) = expenses + recurring costs at their per-month amortized cents (from the snapshot in locked months), so month totals match the Dashboard. `month = null` means the **calendar year**: every expense dated in it, plus recurring costs from the first month with data (or any locked month) through the current month. Unlocked past months use today's recurring costs, since there is no history. Ignored expenses are excluded unless toggled in. Category colors are user data and may repeat, so the donut never relies on color alone (icons on slices, list with every value).
- **Category detail** (`getCategoryDetail` in `queries.js`, `CategoryDetail.jsx`): tapping a category in the Stats list opens a subpage for the period and "Fuori budget" toggle Stats is on; donut slices only highlight. Its total must equal the tapped row, so it and `getCategorySpending` read the same `spendingEntries()`; never re-filter by `categoryId`. Recurring costs sit in a separate read-only block, one line per cost with its amortized share summed over the period, never as rows in the expense list. The header uses the tapped row, not a category lookup, because a locked month can show a deleted category.
- **Expense search is global**: text in the Expenses search box matches notes in every month (`searchExpenses` in `queries.js`), newest first under month headings, 50 rows per "Carica altre". The results total covers all matches, loaded or not. With an empty box the screen shows the selected month as usual.
- **Category delete reassigns** referencing expenses **and recurring costs** to `📦 Altro`; "Altro" is the non-deletable fallback sink. Month snapshots keep their frozen copy. Older versions left recurring costs pointing at deleted categories, so readers must treat an unknown `categoryId` as Altro.
- **Backup reminder** is driven by two `settings` keys: `meta.lastExportDate` and `meta.reminderSnoozedUntil` (both `YYYY-MM-DD`). Show banner when `daysSinceExport > 3 && !isSnoozed`. Manual export updates `meta.lastExportDate`; never auto-export silently.
- **Backup import is destructive** — but **validate first** (`version === 1`, every store is an array; `OPTIONAL_STORES` may be absent) BEFORE touching the DB, then clear+reinsert all stores in a **single idb transaction** so a mid-insert failure rolls back instead of leaving data wiped. Confirm before running. Export JSON has `version: 1` envelope with every store as a top-level array.
- **Calendar dates use local time, never `toISOString().slice(0,10)`** (UTC → off-by-one near midnight in UTC+1/+2). Use `todayLocale()` in `utils/formatters.js`. Applies to backup reminder and `date = today`.
- **Clone expense** copies amount/category/note with `date = today`; `ignored` is not copied, so a clone always counts unless toggled. Reachable from list swipe-right, detail modal, and form "Salva e clona".
- **i18n**: all UI strings go through `useT()` → `t('namespace.key')`, sourced from `src/i18n/locales/it.json` (lightweight custom context, zero deps). Adding a language = drop `en.json`. Category names are user data, NOT catalog keys. Number/date/currency formatting stays in `utils/formatters.js`.

### PWA constraints
- Service worker via vite-plugin-pwa (`generateSW`): **Workbox precache** (revisioned) — NOT a runtime `CacheFirst` rule on the shell (that strands users on a stale `index.html` after deploy). App must work 100% offline after first load.
- **Updates are `registerType: 'prompt'`**, registered by `components/UpdateBanner.jsx` (`useRegisterSW`, `injectRegister: false`). A new build downloads and waits; the banner "Nuova versione disponibile · Aggiorna" sends `SKIP_WAITING` and reloads. Never auto-reload: that would discard a half-typed form. `watchForUpdates` (`src/pwa.js`) checks at launch and on every return to the foreground (at most once a minute), and swallows failures (offline, tunnel down), so the current build keeps running. Settings shows `__BUILD_ID__`: a hash of the build *inputs* (`src/`, `public/`, `index.html`, configs, lockfile), injected via `define` in `vite.config.js` and printed by `npm run build`. It must stay deterministic: a timestamp or other per-build value would change the bundle, and so `sw.js`, on every build, and the update banner would fire with nothing new.
- **ngrok interstitial cookie**: ngrok free answers *every* request, `sw.js` included, with its HTML warning page unless the browser holds `abuse_interstitial=<host>` (set by "Visit Site", expires after 7 days). The installed app never navigates over the network, so it never renews the cookie, and after 7 days update checks fail silently. `renewNgrokPass()` in `src/pwa.js` re-sets it on every launch on `*.ngrok(-free).{app,dev,io}` hosts. Chrome offers no install from an Incognito tab: test installs in a normal tab.
- **Manifest link must carry `crossorigin="use-credentials"`** (`useCredentials: true` in the VitePWA options). `<link rel="manifest">` is fetched with credentials *omitted* by default; behind a cookie-gated tunnel (ngrok free interstitial) that request gets HTML back instead of JSON, the browser sees no manifest, and Android offers a plain home-screen shortcut (browser frame, favicon icon) instead of a real install.
- `index.html` declares `rel="icon"` + `apple-touch-icon` — without them the browser probes `/favicon.ico` (404) and any fallback shortcut has no icon.
- Request `navigator.storage.persist()` at startup (in `main.jsx`/`App.jsx`) so the browser doesn't evict IndexedDB under storage pressure.
- Target Android Chrome install (no Play Store). `display: standalone`, `orientation: portrait`, theme/bg `#0f172a`.

## UI conventions
- Dark mode fixed (not system preference), bg `#0f172a`.
- Confirmations go through `await askConfirm(message, { confirmLabel, danger })` from `useApp()`, rendered by `ConfirmDialog` above any open modal. Never `window.confirm`: it can't be styled and shows the site origin (the ngrok domain) in the installed app. Destructive actions pass `danger: true` and a specific verb as `confirmLabel`.
- Italian UI via i18n catalog; currency EUR formatted `€ 1.234,56` (`formatEuro(cents)` in `utils/formatters.js`).
- Expense lists with actions (detail, edit, clone, delete, month headings, paging) go through `ExpenseRows.jsx`, shared by the Expenses screen, search and the category detail.
- Back (Android gesture, Esc on desktop) closes the topmost layer via `useCloseRequest` (`CloseWatcher`), used by `Modal` and the category subpage. Any new subpage or overlay must use it too. Where the API is missing, back leaves the app.
- Mobile-first 375–430px.
- Month-navigation arrows (`< >`) inspect past months **without** changing the working "current" month.
- `remaining / monthlyBudget` color: green `≥ 50%`, orange `≥ 20% && < 50%`, red `< 20%` (incl. negative / over-budget).

## Build order
Follow spec §"Implementation order": scaffold → **i18n skeleton** → `db.js`/`queries.js` → `useBudget.js` → Dashboard → ExpenseForm → ExpenseList → Settings → backup → recurring/month-nav → PWA manifest+SW+install test.
