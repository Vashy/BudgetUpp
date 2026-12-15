import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { I18nProvider } from './i18n/index.jsx'
import './index.css'
import { renewNgrokPass } from './pwa.js'

// Before the service worker's first update check of this launch (see pwa.js).
renewNgrokPass()

// Ask for persistent storage at startup so Chrome doesn't evict IndexedDB under storage pressure.
// When the PWA is installed to the Android home screen this is granted automatically.
async function requestPersistentStorage() {
  if (navigator.storage?.persist) {
    const granted = await navigator.storage.persist()
    console.log(granted ? '[Storage] Persistent ✓' : '[Storage] Best-effort')
  }
}
requestPersistentStorage()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </React.StrictMode>,
)
