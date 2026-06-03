# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Current state

Implemented — all 7 build milestones. Stack installed; production build and the data-layer smoke check are green. `prompt_budget_pwa.md` is the spec / source of truth. **Code & identifiers are English; UI copy is Italian via the i18n catalog** (`src/i18n/locales/it.json`). Three screens (Dashboard / Expenses / Settings) via **state-based tab nav — no react-router**.

## Stack & commands

React 18 + Vite, vite-plugin-pwa (`generateSW` + `autoUpdate`), Tailwind CSS, `idb`. No backend / accounts / cloud — all data on-device.

- `npm install` — deps (already installed)
- `npm run dev` — dev server
- `npm run build` — production build (emits `dist/sw.js` + `dist/manifest.webmanifest`)
- `npm run preview` — serve the build (use this for PWA install / offline testing, not `dev`)
- `node scripts/smoke-db.mjs` — headless data-layer check (queries + backup round-trip + recurrence catch-up) via `fake-indexeddb`

The smoke script substitutes for click-testing the data layer (no browser available in CI). No UI test runner yet — confirm before adding one.

## Architecture

Bottom-tab PWA, three screens via state-based tab nav (no router). Shared app glue — a data-version `reload()` trigger that hooks depend on to refetch after mutations, a toast, and the global expense add/edit modal — lives in `src/state/app.jsx` (`useApp`). Layout: `components/` (+ `components/settings/`), `db/`, `hooks/`, `i18n/`, `state/`, `utils/`. Data hooks (`useBudget`, `useCategories`, `useMonthExpenses`, …) re-query whenever `dataVersion` bumps.

**Data layer (`src/db/`)** — IndexedDB `budget-app`, all CRUD funnels through `queries.js`; store setup in `db.js`; backup logic isolated in `backup.js`. Stores: `incomes`, `settings` (key-value), `monthly_overrides`, `categories` (emoji-prepopulated), `expenses`, `recurring_templates`. Settings keys are namespaced: `pref.*` = user preferences (`pref.annualLimit`, `pref.currency`), `meta.*` = app housekeeping (`meta.lastExportDate`, `meta.reminderSnoozedUntil`).

**Core budget math** — the central derived value is `remaining`, recomputed live:
```
monthlyLimit = override(year, month) ?? annualLimit / 12
remaining    = monthlyLimit - sum(expenses in current month)
```
Lives in `hooks/useBudget.js`. The annual limit is stored once; per-month overrides are sparse — never persist all 12 months, fall back to `annualLimit / 12`.

### Invariants that span files
- **Money is integer cents everywhere.** `amount`, `limit`, `annualLimit` stored as integers (€12,34 → `1234`). Convert euro↔cents only at input/display in `utils/formatters.js`. Never sum floats.
- **IDs are `crypto.randomUUID()` strings** (explicit keyPath, not `autoIncrement`) so backup round-trips and `categoryId`/`recurringId` refs stay stable across import.
- **`annualLimit` is stored** (settings key `pref.annualLimit`), **monthly is derived.** Default `0` — never `NaN`. Don't store monthly limits except as explicit overrides. When `annualLimit === 0`, dashboard shows an "imposta budget" empty-state. `totalIncome` is informational only; it does NOT feed `remaining`.
- **Recurrence is interval-based** (`recurring_templates.intervalWeeks`: 4/8/52/104 weeks, extensible via a list — no hardcoded "monthly"). `nextDueDate` is the scheduling cursor; a template is *due* when `todayLocale() >= nextDueDate`. Materialize loops while due, creating an `expense` (`recurringId` set, `date = nextDueDate`) and advancing `nextDueDate += intervalWeeks*7` days — this catches up missed periods AND is the idempotency mechanism (re-run is a no-op once cursor passes today). Banner + Settings "Conferma ricorrenti" act on due templates. NB: weeks ≠ calendar months (monthly = 28-day cadence).
- **Category delete reassigns** referencing expenses to `📦 Altro`; "Altro" is the non-deletable fallback sink.
- **Backup reminder** is driven by two `settings` keys: `meta.lastExportDate` and `meta.reminderSnoozedUntil` (both `YYYY-MM-DD`). Show banner when `daysSinceExport > 3 && !isSnoozed`. Manual export updates `meta.lastExportDate`; never auto-export silently.
- **Backup import is destructive** — but **validate first** (`version === 1`, every store is an array) BEFORE touching the DB, then clear+reinsert all stores in a **single idb transaction** so a mid-insert failure rolls back instead of leaving data wiped. Confirm before running. Export JSON has `version: 1` envelope with every store as a top-level array.
- **Calendar dates use local time, never `toISOString().slice(0,10)`** (UTC → off-by-one near midnight in UTC+1/+2). Use `todayLocale()` in `utils/formatters.js`. Applies to backup reminder, recurrence due-detection, and `date = today`.
- **Clone expense** copies amount/category/note with `date = today`. Reachable from list swipe-right, detail modal, and form "Salva e clona".
- **i18n**: all UI strings go through `useT()` → `t('namespace.key')`, sourced from `src/i18n/locales/it.json` (lightweight custom context, zero deps). Adding a language = drop `en.json`. Category names are user data, NOT catalog keys. Number/date/currency formatting stays in `utils/formatters.js`.

### PWA constraints
- Service worker via vite-plugin-pwa (`generateSW`): **Workbox precache** (revisioned) + `registerType: 'autoUpdate'` — NOT a runtime `CacheFirst` rule on the shell (that strands users on a stale `index.html` after deploy). App must work 100% offline after first load.
- Request `navigator.storage.persist()` at startup (in `main.jsx`/`App.jsx`) so the browser doesn't evict IndexedDB under storage pressure.
- Target Android Chrome install (no Play Store). `display: standalone`, `orientation: portrait`, theme/bg `#0f172a`.

## UI conventions
- Dark mode fixed (not system preference), bg `#0f172a`.
- Italian UI via i18n catalog; currency EUR formatted `€ 1.234,56` (`formatEuro(cents)` in `utils/formatters.js`).
- Mobile-first 375–430px.
- Month-navigation arrows (`< >`) inspect past months **without** changing the working "current" month.
- `remaining / monthlyLimit` color: green `≥ 50%`, orange `≥ 20% && < 50%`, red `< 20%` (incl. negative / over-budget).

## Build order
Follow spec §"Implementation order": scaffold → **i18n skeleton** → `db.js`/`queries.js` → `useBudget.js` → Dashboard → ExpenseForm → ExpenseList → Settings → backup → recurring/month-nav → PWA manifest+SW+install test.
