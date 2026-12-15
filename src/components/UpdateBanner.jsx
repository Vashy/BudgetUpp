import { useRegisterSW } from 'virtual:pwa-register/react'
import { useT } from '../i18n/index.jsx'
import { watchForUpdates } from '../pwa.js'

// Registers the service worker and, when a new build has been downloaded and is waiting,
// offers to switch to it. "Aggiorna" activates it and reloads; dismissing keeps the current
// build until the next launch (or until every window of the app has been closed).
// Mount exactly once, in flow above <main> (Shell): sticky, so it pushes the screen down
// instead of covering the Dashboard header.
export default function UpdateBanner() {
  const t = useT()
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ onRegisteredSW: (_url, registration) => watchForUpdates(registration) })

  if (!needRefresh) return null
  return (
    <div className="sticky top-0 z-40 px-3 pt-2">
      <div className="flex items-center gap-2 rounded-xl bg-emerald-700 shadow-lg pl-4 pr-1 py-1">
        <span className="flex-1 text-sm font-medium">{t('pwa.updateAvailable')}</span>
        <button onClick={() => updateServiceWorker()} className="rounded-lg bg-white/15 px-3 py-2 text-sm font-semibold">
          {t('pwa.update')}
        </button>
        <button
          onClick={() => setNeedRefresh(false)}
          className="w-9 h-9 text-lg text-emerald-100"
          aria-label={t('pwa.later')}
        >
          ×
        </button>
      </div>
    </div>
  )
}
