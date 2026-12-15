import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// PWA: Workbox precache (generateSW) of all built assets + 'prompt' updates: a new build waits
// until the user taps "Aggiorna" (UpdateBanner), so a reload never discards a half-typed form.
// NOT a runtime CacheFirst rule on the shell — revisioned precache avoids a stale index.html after deploy.
export default defineConfig({
  // Build stamp (ISO time, not the git hash: uncommitted builds get deployed too), shown in Settings.
  define: { __BUILD_ID__: JSON.stringify(new Date().toISOString()) },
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
