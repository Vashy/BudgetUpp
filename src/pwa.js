// PWA housekeeping that runs outside React.

// ngrok's free plan answers every request with an HTML warning page until the browser holds
// its `abuse_interstitial` cookie (value = host, set by the page's "Visit Site" button, valid
// 7 days). An installed app opens from the service-worker cache and never sees that page
// again, so once the cookie lapses every sw.js update check gets HTML and fails silently:
// the app is stuck on the old build. The cookie is a plain JS cookie, so renew it ourselves
// on every launch. Harmless if ngrok changes its scheme (updates just stop, as before).
export function renewNgrokPass() {
  if (!/\.ngrok(-free)?\.(app|dev|io)$/.test(location.hostname)) return
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toUTCString()
  document.cookie = `abuse_interstitial=${location.host};expires=${expires};path=/;SameSite=None;Secure`
}

// Look for a new build at launch and whenever the app returns to the foreground (an
// installed app resumed from the background never navigates, so the browser won't check
// on its own). Offline or tunnel down → the check fails and the current build keeps running.
export function watchForUpdates(registration) {
  if (!registration) return
  let last = 0
  const check = () => {
    if (!navigator.onLine || Date.now() - last < 60_000) return // at most once a minute
    last = Date.now()
    registration.update().catch(() => {})
  }
  check()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check()
  })
}
