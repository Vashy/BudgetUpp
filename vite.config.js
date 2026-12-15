import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

// Build ID = hash of everything that goes into the bundle (not of dist/: the ID lives inside
// it). Same source → same ID → byte-identical bundle and sw.js → the browser sees no update
// and shows no banner. A timestamp would make every build look like a new version.
const BUILD_INPUTS = ['src', 'public', 'index.html', 'vite.config.js', 'tailwind.config.js', 'postcss.config.js', 'package-lock.json']
function hashBuildInputs() {
  const h = createHash('sha256')
  const walk = (p) => {
    const st = statSync(p, { throwIfNoEntry: false })
    if (!st) return
    if (st.isDirectory()) for (const f of readdirSync(p).sort()) walk(join(p, f))
    else h.update(p).update('\0').update(readFileSync(p)).update('\0')
  }
  BUILD_INPUTS.forEach(walk)
  return h.digest('hex').slice(0, 8)
}
const BUILD_ID = hashBuildInputs()
console.log(`Build ID: ${BUILD_ID}`) // match it against Settings → "Versione …" on the phone

// PWA: Workbox precache (generateSW) of all built assets + 'prompt' updates: a new build waits
// until the user taps "Aggiorna" (UpdateBanner), so a reload never discards a half-typed form.
// NOT a runtime CacheFirst rule on the shell — revisioned precache avoids a stale index.html after deploy.
export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) }, // shown in Settings
  // host:true exposes on the LAN; allowedHosts lets a tunnel (ngrok/cloudflared) reach `vite preview`.
  server: { host: true },
  preview: { host: true, allowedHosts: true },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      // Registered from UpdateBanner via virtual:pwa-register/react, not an injected script.
      injectRegister: false,
      // <link rel="manifest"> is fetched with credentials OMITTED by default, so cookie-gated
      // origins (e.g. the ngrok free interstitial) answer it with HTML instead of the manifest →
      // browser sees no manifest → "create shortcut" instead of a real install. Send the cookies.
      useCredentials: true,
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-512-maskable.png'],
      manifest: {
        id: '/',
        name: 'Budget',
        short_name: 'Budget',
        description: 'Budget personale offline-first',
        lang: 'it',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        start_url: '/',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
})
