import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// PWA: Workbox precache (generateSW) of all built assets + autoUpdate.
// NOT a runtime CacheFirst rule on the shell — revisioned precache avoids a stale index.html after deploy.
export default defineConfig({
  // host:true exposes on the LAN; allowedHosts lets a tunnel (ngrok/cloudflared) reach `vite preview`.
  server: { host: true },
  preview: { host: true, allowedHosts: true },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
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
