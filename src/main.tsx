import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { enlacesExternosAlSistema, esNativa } from './lib/nativo'

// En el navegador, el service worker guarda la app para usarla sin conexión.
// Dentro de la app instalada (Tauri o Capacitor) los archivos ya están en el dispositivo: no hace falta.
if (!esNativa()) import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch(() => {})
enlacesExternosAlSistema()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
