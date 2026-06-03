# Prompt — PWA Budget Personale (Claude Code)

Crea una **Progressive Web App offline-first** per la gestione del budget personale,
installabile su Android tramite Chrome senza Android Studio né Play Store.

---

## Stack tecnico

- **React 18 + Vite**
- **vite-plugin-pwa** — service worker + manifest per installazione Android
- **Tailwind CSS** — stile
- **idb** — wrapper IndexedDB per persistenza locale
- **Nessun backend, nessun account, nessun cloud sync** — tutto sul dispositivo

---

## Modello dati (IndexedDB — db name: `budget-app`)

### store: `incomes`
```
{ id, name: string, amount: number, active: boolean }
```
Entrate fisse mensili (es. stipendio). Più entrate possibili.

### store: `settings`
```
{ key: string, value: any }
```
Chiave-valore per configurazione globale. Chiavi usate:
- `annual_limit` → number (limite annuale di spesa)
- `currency` → `"EUR"` (default)

### store: `monthly_overrides`
```
{ id, year: number, month: number (1-12), limit: number }
```
Override del budget per un mese specifico.
**Logica**: il limite mensile effettivo è `monthly_overrides[anno][mese] ?? annual_limit / 12`.

### store: `categories`
```
{ id, name: string, icon: string (emoji), color: string (hex) }
```
Categorie spese. Prepopola con: 🍽️ Cibo, 🚗 Trasporti, 🏠 Casa, 🛒 Spesa, 🎉 Svago, 💊 Salute, 👕 Abbigliamento, 📦 Altro.

### store: `expenses`
```
{ id, date: string (ISO), amount: number, categoryId: string,
  note: string, recurringId: string|null }
```
`recurringId` non-null indica che la spesa appartiene a una serie ricorrente.

### store: `recurring_templates`
```
{ id, amount: number, categoryId: string, note: string, active: boolean }
```
Template per spese ricorrenti mensili (da proporre a inizio mese).

---

## Logica core — Budget residuo

```
total_income      = sum(incomes dove active = true)
monthly_limit     = monthly_overrides[anno][mese] ?? annual_limit / 12
spent_this_month  = sum(expenses dove date nel mese corrente)
remaining         = monthly_limit - spent_this_month
```

`remaining` è **il numero principale dell'app**, sempre visibile e aggiornato in tempo reale.

---

## Schermate (bottom tab navigation)

### 1. Dashboard `/`

Layout:
1. **Header**: mese corrente con frecce `< >` per navigare tra mesi
2. **Card principale** — occupa almeno 35% dello schermo:
   - Numero grande: `remaining` (€ residui del mese)
   - Colore dinamico: verde ≥ 50% del limite, arancio 20–50%, rosso < 20%
   - Sottotitolo: `spesi X€ su Y€`
   - Barra di progresso lineare
3. **Card secondaria**: entrate totali del mese | limite mensile | eventuale messaggio "+X€ non spesi a [mese precedente]" (solo informativo)
4. **Lista ultime spese** (max 10, con link a lista completa):
   - Ogni riga: icona categoria, nota, data, importo
   - Tap per aprire modale dettaglio/modifica
5. **Banner ricorrenti** (solo se siamo nei primi 5 giorni del mese e ci sono template attivi):
   - "Hai X spese ricorrenti da confermare" → bottone "Gestisci"
6. **FAB** (+) in basso a destra per aggiungere spesa

### 2. Spese `/expenses`

- Filtro mese/anno in alto (default mese corrente)
- Ricerca testuale per nota (filtro live)
- Lista cronologica inversa (più recente prima)
- Ogni riga:
  - Icona categoria (colorata), nota, data, importo
  - Swipe a sinistra → elimina (con conferma)
  - Swipe a destra → clona (apre form precompilato, data = oggi)
  - Tap → modale dettaglio con bottoni Modifica / Clona / Elimina
- Totale mese in fondo alla lista

### 3. Impostazioni `/settings`

Sezioni:
- **Entrate**: lista entrate + bottone aggiungi. Ogni entrata: nome, importo, toggle attivo/inattivo, modifica, elimina.
- **Budget**: campo `Budget annuale` → mostra automaticamente "= X€/mese". Sotto, accordion "Personalizza mesi": griglia 12 mesi con campo importo sovrascrivibile; mesi non modificati mostrano il valore di default.
- **Categorie**: lista con colore+emoji, CRUD completo.
- **Spese ricorrenti**: lista template, toggle attivo/inattivo, CRUD.
- **Backup e ripristino** (vedi sezione dedicata sotto).

---

## Feature QoL

- **Clona spesa**: copia importo, categoria, nota su nuova spesa con data = oggi. Disponibile da lista (swipe), da modale dettaglio, e dal form con tasto "Salva e clona" (salva la spesa corrente e riapre il form precompilato).
- **Ricorrenti**: a inizio mese (giorno 1–5) il banner in dashboard propone di confermare le spese ricorrenti attive. Confermando, vengono aggiunte come spese normali con `recurringId` impostato.
- **Navigazione mese**: le frecce `< >` nella dashboard (e nella lista spese) permettono di ispezionare mesi passati senza modificare il mese "corrente" di lavoro.

---

## Backup e ripristino

### Esporta dati
Bottone "Esporta backup" nelle Impostazioni. Scarica un file `budget-backup-YYYY-MM-DD.json` contenente tutti i dati di tutti gli store:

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

Implementazione: leggere tutti gli store con `idb`, serializzare in JSON, scaricare tramite `URL.createObjectURL(new Blob([json], { type: 'application/json' }))`.

### Importa dati
Bottone "Ripristina da backup" nelle Impostazioni. Apre un file picker (`<input type="file" accept=".json">`). Dopo la selezione:
1. Mostra dialog di conferma: **"Questa operazione sovrascriverà tutti i dati attuali. Continuare?"**
2. Se confermato: svuota tutti gli store e reinserisce i dati dal JSON
3. Toast di conferma + reload della UI

### Reminder backup

Nessun backup automatico silenzioso. L'app ricorda periodicamente all'utente di eseguire un export manuale.

#### Logica

Due chiavi in `settings`:
- `lastExportDate` — stringa `YYYY-MM-DD`, aggiornata ogni volta che l'utente completa un export manuale
- `reminderSnoozedUntil` — stringa `YYYY-MM-DD`, impostata quando l'utente dismette il banner

Ad ogni apertura dell'app, calcolare:

```javascript
const today = new Date().toISOString().slice(0, 10);
const daysSinceExport = differenzaGiorni(today, lastExportDate); // Infinity se mai esportato
const isSnoozed = reminderSnoozedUntil && today < reminderSnoozedUntil;

const showReminder = daysSinceExport > 3 && !isSnoozed;
```

#### UI — Banner reminder

Banner non intrusivo, mostrato in cima alla Dashboard (sotto l'header, sopra la card principale):

```
┌──────────────────────────────────────────────────┐
│ 💾 Ultimo backup: 5 giorni fa                    │
│    [Esporta ora]          [Ricordami tra 3 giorni] │
└──────────────────────────────────────────────────┘
```

- Se non è mai stato fatto un export: testo "Nessun backup eseguito"
- **"Esporta ora"**: esegue l'export manuale direttamente → aggiorna `lastExportDate` → nasconde il banner
- **"Ricordami tra 3 giorni"**: imposta `reminderSnoozedUntil = today + 3 giorni` → nasconde il banner fino ad allora
- Il banner non è una modale e non blocca l'uso dell'app.

### Nota UX
Nella sezione Backup, mostrare un piccolo testo informativo:
> "I tuoi dati sono salvati solo su questo dispositivo. Esegui un backup periodico per non perderli in caso di reset o reinstallazione del browser."

---

## PWA — requisiti

- `manifest.json`: `name: "Budget"`, `short_name: "Budget"`, `display: standalone`, `orientation: portrait`, `theme_color: #0f172a`, `background_color: #0f172a`
- Icone: genera SVG placeholder per 192×192 e 512×512 (sfondo scuro, simbolo € bianco)
- **Service Worker** (via vite-plugin-pwa): strategia `CacheFirst` per tutti gli asset; `NetworkFirst` per nulla (app completamente offline)
- L'app deve funzionare al 100% senza connessione dopo il primo caricamento

### Persistent Storage

All'avvio dell'app (in `main.jsx` o `App.jsx`), richiedere subito lo storage persistente:

```javascript
async function requestPersistentStorage() {
  if (navigator.storage?.persist) {
    const granted = await navigator.storage.persist();
    console.log(granted ? '[Storage] Persistente ✓' : '[Storage] Best-effort');
  }
}
requestPersistentStorage();
```

Quando la PWA è installata sulla home screen Android, Chrome concede la persistenza automaticamente. Questo impedisce che il browser svuoti IndexedDB in condizioni di storage basso.

---

## UI/UX

- **Tema**: dark mode fissa (non system preference) — sfondo `#0f172a` (slate-900)
- **Lingua**: italiano in tutta la UI
- **Valuta**: EUR, formato `€ 1.234,56`
- **Viewport**: ottimizzato per 375–430px (mobile first), utilizzabile anche su tablet
- **Transizioni**: leggere fade/slide tra schermate (non pesanti)
- **Toast notifications**: feedback per salvataggio, eliminazione, clonazione spesa

---

## Struttura file

```
src/
  components/
    Dashboard.jsx
    ExpenseForm.jsx        # form aggiunta/modifica spesa
    ExpenseList.jsx
    ExpenseDetail.jsx      # modale dettaglio
    Settings.jsx
    BackupRestore.jsx      # export/import JSON
    RecurringBanner.jsx
    BottomNav.jsx
  db/
    db.js                  # setup idb, creazione store
    queries.js             # tutte le operazioni CRUD
    backup.js              # exportAll(), importAll(), checkBackupReminder()
  hooks/
    useBudget.js           # calcola remaining, monthly_limit, ecc.
    useExpenses.js
    useSettings.js
  utils/
    formatters.js          # formattaEuro(), formattaData()
  App.jsx
  main.jsx
public/
  icons/
    icon-192.svg
    icon-512.svg
  manifest.json
vite.config.js             # con VitePWA configurato
```

---

## Ordine di implementazione

1. Setup Vite + React + Tailwind + vite-plugin-pwa + idb
2. `db.js` e `queries.js` — tutti gli store e le query
3. `useBudget.js` — logica core del calcolo remaining
4. **Dashboard** — la schermata principale completa
5. **ExpenseForm** — aggiunta spesa con "Salva e clona"
6. **ExpenseList** — lista con swipe, clona, elimina
7. **Settings** — tutte le sezioni incluso Backup
8. `backup.js` — `exportAll()`, `importAll()`, `checkBackupReminder()` + componente `BackupRestore.jsx` + banner reminder in Dashboard
9. Banner ricorrenti + navigazione mese
10. PWA manifest + service worker + persistent storage + test installazione
