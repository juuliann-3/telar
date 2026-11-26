import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Política de seguridad solo en producción (en desarrollo Vite inyecta scripts en línea).
// connect-src limita la red a la propia app y a la API de GitHub: el token no puede ir a otro sitio.
const csp: Plugin = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<head>', `<head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https://api.github.com ipc: http://ipc.localhost; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'">
    <meta name="referrer" content="no-referrer">`),
}

export default defineConfig({
  base: './',
  plugins: [
    react(), tailwindcss(), csp,
    // Service worker: guarda toda la app (incluido el editor, que se carga aparte) para que funcione sin conexión
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null, // se registra en main.tsx, y solo en el navegador
      includeAssets: ['favicon.svg'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'], maximumFileSizeToCacheInBytes: 6 * 1024 * 1024, navigateFallback: 'index.html', cleanupOutdatedCaches: true },
      manifest: {
        name: 'Telar', short_name: 'Telar', description: 'Notas enlazadas y bases de datos sobre tus propios archivos Markdown, también sin conexión',
        lang: 'es', start_url: './', scope: './', display: 'standalone', background_color: '#ffffff', theme_color: '#0b6b6b',
        shortcuts: [
          { name: 'Apuntar algo', short_name: 'Apuntar', description: 'Nota rápida en la página de hoy', url: './#/capturar', icons: [{ src: 'icono-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Nota de hoy', short_name: 'Hoy', url: './#/hoy', icons: [{ src: 'icono-192.png', sizes: '192x192', type: 'image/png' }] },
        ],
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
