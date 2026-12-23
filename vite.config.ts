import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const base = '/deutsch-daily/' // must match the GitHub repo name

export default defineConfig({
  base,
  plugins: [
    VitePWA({
      registerType: 'prompt', // without prompt code: an update waits until the app is closed
      injectRegister: 'script-defer',
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        id: base,
        name: 'deutsch-daily',
        short_name: 'deutsch-daily',
        description: 'Daily German practice',
        lang: 'en',
        display: 'standalone',
        background_color: '#14161a',
        theme_color: '#14161a',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
