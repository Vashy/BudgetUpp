# Budget — Personal Budget PWA

Offline-first personal budgeting app. Installable on Android via the browser — no Play Store, no account,
no backend. All data lives on the device (IndexedDB). UI in Italian.

**Stack:** React 18 + Vite · Tailwind CSS · `idb` · vite-plugin-pwa (Workbox).

## Budget model

Cashflow: the monthly budget is **auto-derived**, not set by hand.

```
monthlyBudget = (Σ active income − Σ active fixed costs)   ·  amortized per month
remaining     = monthlyBudget − variable expenses logged this month
```

Income and fixed/recurring costs each carry a **cadence in months** (1, 2, 3, 6, 12, 24) and are
amortized (`amount / months`). Fixed costs only feed the budget — they are not logged as expenses. A
per-month **override** can cap any month manually.

An expense can be marked **fuori budget** (`ignored`): it stays in the list but is not subtracted from
`remaining`. Meant for big one-off purchases paid with spare money.

The **Statistiche** tab shows spending by category for a month or a calendar year, recurring costs included
at their monthly share. Tap a category to see the expenses and recurring costs behind its total.

## Development

```bash
npm install
npm run dev        # dev server
npm run build      # production build → dist/ (service worker + manifest)
npm run preview    # serve the build (use this for offline / install testing)
npm run icons      # regenerate PNG app icons from public/icons/icon-512.svg
node scripts/smoke-db.mjs   # headless data-layer check (fake-indexeddb)
```

## Install on your phone (Android)

The app installs as a standalone PWA (fullscreen, no URL bar). Two requirements, both already handled:
a **secure context (HTTPS)** and **PNG icons**. Plain `http://<lan-ip>` will *not* offer a real install —
you need HTTPS.

Works in **Chrome** or **Brave** (both Chromium-based); the steps are identical.

### Quick — temporary tunnel (ngrok)

Because the app is offline-first, you only need a public URL for the **first** load: once installed, the
service worker has cached everything and it runs without your machine.

```bash
npm run build
npm run preview -- --port 4173      # terminal 1
ngrok http 4173                     # terminal 2  → prints https://xxxx.ngrok-free.app
```

> **Shortcut:** `npm run phone` builds, then opens a split tmux window with `preview` and `ngrok`
> side by side (needs `tmux` + `ngrok`). The ngrok pane shows the URL to open on your phone.
>
> For a **stable URL** — so the installed app **updates in place and keeps its data** — claim your
> free ngrok static domain (ngrok dashboard) and run:
> `NGROK_DOMAIN=yourname.ngrok-free.app npm run phone`.

On the phone:
1. Open the `https://….ngrok-free.app` URL (tap **Visit Site** past ngrok's warning page).
2. Browser menu **⋮** → **Install app** (Italian: *Installa app*).
   - If you only see **Add to Home screen** / *Aggiungi a schermata Home*, reload the page once — that
     creates a plain shortcut (opens in a tab), not the standalone app.
3. The app icon lands on your home screen and opens fullscreen.
4. Done — stop `preview` and `ngrok`; the installed app keeps working offline.

> Free ngrok gives a new URL each run, so each session is a clean origin (no stale cache to fight).

### Permanent — static deploy (recommended for daily use)

Deploy the static `dist/` once to any HTTPS host, then install from that URL (no PC needed afterwards):

```bash
npm run build
npx vercel deploy --prod dist          # or: npx netlify deploy --prod --dir dist
```

…or GitHub Pages / Cloudflare Pages. To pick up an update: rebuild, redeploy, then reopen the installed app.

## Data & backup

- Everything is stored **only on the device** — reinstalling the browser or clearing site data wipes it.
- **Settings → Backup e ripristino**: export a JSON backup, restore one, or **Cancella tutti i dati** (wipe
  and re-seed). The dashboard nudges you to back up if it's been a while.
- Moving to a new phone = export on the old one, install on the new one, import the JSON.
