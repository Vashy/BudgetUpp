# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Current state

Greenfield. Repo contains only `prompt_budget_pwa.md` — the **full spec** for an offline-first personal-budgeting PWA. No code scaffolded yet. `prompt_budget_pwa.md` is the source of truth; read it before implementing. UI text and spec are in Italian.

## Stack & commands

Target stack (not yet installed): React 18 + Vite, vite-plugin-pwa, Tailwind CSS, `idb` (IndexedDB wrapper). No backend, no accounts, no cloud — all data on-device.

Once scaffolded (`npm create vite@latest`), expected commands:
- `npm run dev` — dev server
- `npm run build` — production build (generates service worker + manifest)
- `npm run preview` — serve build (use this to test PWA install / offline, not `dev`)

No test runner is specified in the spec. Confirm with user before adding one.

## Architecture

Bottom-tab PWA, three screens: Dashboard `/`, Expenses `/expenses`, Settings `/settings`. Planned layout in spec §"Struttura file" — `components/`, `db/`, `hooks/`, `utils/`.

**Data layer (`src/db/`)** — IndexedDB `budget-app`, all CRUD funnels through `queries.js`; store setup in `db.js`; backup logic isolated in `backup.js`. Stores: `incomes`, `settings` (key-value), `monthly_overrides`, `categories` (emoji-prepopulated), `expenses`, `recurring_templates`.

**Core budget math** — the central derived value is `remaining`, recomputed live:
```
monthly_limit = monthly_overrides[year][month] ?? annual_limit / 12
remaining     = monthly_limit - sum(expenses in current month)
```
Lives in `hooks/useBudget.js`. The annual limit is stored once; per-month overrides are sparse — never persist all 12 months, fall back to `annual_limit / 12`.

### Invariants that span files
- **`annual_limit` is stored, monthly is derived.** Don't store monthly limits except as explicit overrides. Display "= X€/mese" from the annual value.
- **`expenses.recurringId`** non-null ⇒ expense came from a `recurring_templates` series. Confirming the dashboard recurring-banner (days 1–5 of month, active templates) inserts normal expenses with `recurringId` set.
- **Backup reminder** is driven by two `settings` keys: `lastExportDate` and `reminderSnoozedUntil` (both `YYYY-MM-DD`). Show banner when `daysSinceExport > 3 && !isSnoozed`. Manual export updates `lastExportDate`; never auto-export silently.
- **Backup import is destructive** — wipes all stores then reinserts from JSON. Must confirm before running. Export JSON has `version: 1` envelope with every store as a top-level array.
- **Clone expense** copies amount/category/note with `date = today`. Reachable from list swipe-right, detail modal, and form "Salva e clona".

### PWA constraints
- Service worker via vite-plugin-pwa, `CacheFirst` for all assets — app must work 100% offline after first load.
- Request `navigator.storage.persist()` at startup (in `main.jsx`/`App.jsx`) so the browser doesn't evict IndexedDB under storage pressure.
- Target Android Chrome install (no Play Store). `display: standalone`, `orientation: portrait`, theme/bg `#0f172a`.

## UI conventions
- Dark mode fixed (not system preference), bg `#0f172a`.
- Italian everywhere; currency EUR formatted `€ 1.234,56` (centralize in `utils/formatters.js`).
- Mobile-first 375–430px.
- Month-navigation arrows (`< >`) inspect past months **without** changing the working "current" month.
- `remaining` color thresholds: green ≥ 50% of limit, orange 20–50%, red < 20%.

## Build order
Follow spec §"Ordine di implementazione": scaffold → `db.js`/`queries.js` → `useBudget.js` → Dashboard → ExpenseForm → ExpenseList → Settings → backup → recurring/month-nav → PWA manifest+SW+install test.
